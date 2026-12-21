"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSelectedLayoutSegments, useRouter } from "next/navigation";
import type { Route } from "next";
import type { ReactNode } from "react";
import type { SessionPayload } from "@/types/auth";
import { AppSidebar } from "@/components/navigation/app-sidebar";
import { RoleBadge } from "@/components/ui/role-badge";
import { AppFooter } from "@/components/layout/app-footer";
import { BranchSelector } from "@/components/branch-selector";
import { ChevronLeft, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { applyUserTheme } from "@/components/ui/theme-toggle";
import { apiFetch } from "@/lib/client/api";
import { getRoleColor } from "@/lib/role-colors";
import { BARBERSHOP_HOME, canSeeBarbershop, focusedRoutesFor, isBarbershopOnly, isCargoOnlyRoute, isRouteAllowedForRole, resolveRoleHome } from "@/modules/rbac/role-routing";

type ShellSession = Pick<
  SessionPayload,
  "userId" | "username" | "roleCode" | "globalRoles" | "branchMemberships" | "branchIds" | "primaryBranchId" | "effectiveCapabilities" | "themePreference" | "branches"
>;

const MODULE_META: Record<string, { title: string; subtitle: string }> = {
  master: { title: "Inicio", subtitle: "Paquetes, clientes, caja y equipo de BM Cargo de un vistazo." },
  branch: { title: "Sucursal", subtitle: "Caja, operación del día y control de la sucursal." },
  owner: { title: "Propietario", subtitle: "Configuración de módulos y permisos." },
  "system-admin": { title: "Administración del sistema", subtitle: "Roles, permisos y configuración técnica." },
  warehouse: { title: "Bodega", subtitle: "Recepción, pesaje, medición y consolidación de paquetes." },
  shipments: { title: "Embarques", subtitle: "Carga aérea y marítima: carrier, documentación y prorrateo." },
  customs: { title: "Aduana", subtitle: "Declaración y despacho de los embarques que llegan a Nicaragua." },
  delivery: { title: "Reparto a domicilio", subtitle: "Tus entregas de hoy, en el orden de la ruta sugerida." },
  customers: { title: "Casilleros", subtitle: "Cada cliente con su número, su teléfono y sus paquetes." },
  barbershop: { title: "Barbería", subtitle: "Agenda del día, servicios y cobro." },
  tracking: { title: "Rastrear paquete", subtitle: "Con el código Harbor o con el tracking de la tienda (UPS, USPS, FedEx, Amazon)." },
};

const SECTION_META: Record<string, { title: string; subtitle: string }> = {
  branches: { title: "Sucursales", subtitle: "Bodega de Doral (Miami) y sucursal de Managua." },
  users: { title: "Usuarios y roles", subtitle: "Quién entra al sistema y qué puede ver cada uno." },
  brain: { title: "Centro de Decisiones", subtitle: "Recomendaciones y alertas del sistema." },
  reports: { title: "Reportes", subtitle: "Indicadores y consultas para seguimiento gerencial." },
  approvals: { title: "Aprobaciones", subtitle: "Solicitudes pendientes, evidencia y resoluciones." },
  audit: { title: "Auditoría", subtitle: "Bitácora de cambios y actividad sensible." },
  "cash-boxes": { title: "Cajas", subtitle: "Sesiones, diferencias y control de efectivo." },
  dispatch: { title: "Mostrador", subtitle: "Buscá al cliente, cobrá y entregá sus paquetes." },
  settings: { title: "Configuración", subtitle: "Preferencias del sistema y operaciones." },
  "module-config": { title: "Módulos", subtitle: "Capacidades disponibles para la operación." },
  "role-config": { title: "Roles y permisos", subtitle: "Matriz de acceso por perfil y módulo." },
  receiving: { title: "Recepción", subtitle: "Confirmá el paquete en Doral; cuando llegue acá, el mismo código lo pesa y cotiza." },
  orphans: { title: "Paquetes sin dueño", subtitle: "Llegaron sin pre-alerta: asignales su casillero." },
  stock: { title: "Paquetes en bodega", subtitle: "Recibidos y aún no embarcados, por ubicación y días en bodega." },
  consolidation: { title: "Consolidados", subtitle: "Agrupación de paquetes para asignar a un embarque." },
  arrivals: { title: "Llegada a Nicaragua", subtitle: "Descarga, verificación y paso a disponible." },
  // Sin estas, la barra decía "Inicio" en media sección del master.
  cash: { title: "Caja", subtitle: "Abrí, conciliá y cerrá la sesión de la caja física." },
  finance: { title: "Finanzas", subtitle: "Gastos, precios, planilla y rentabilidad por sucursal." },
  treasury: { title: "Tesorería", subtitle: "Bancos, traslados y el efectivo que sale de las cajas." },
  operations: { title: "Día operativo", subtitle: "Apertura, cierres de caja y el checklist del día." },
  expenses: { title: "Gastos", subtitle: "Lo que se gasta en cada sucursal, con su comprobante." },
  security: { title: "Seguridad", subtitle: "Sesiones, bloqueos y actividad sensible." },
  history: { title: "Historial", subtitle: "Lo que pasó en el sistema, día por día." },
  cameras: { title: "Cámaras", subtitle: "Vigilancia de las sucursales." },
  "cash-closure-reports": { title: "Cierres de caja", subtitle: "Cada cierre con su diferencia y su responsable." },
};

function resolveHeaderMeta(segments: string[]) {
  const root = segments[0] ?? "master";

  const section = [...segments].reverse().find((segment) => SECTION_META[segment]);
  return section ? SECTION_META[section] : MODULE_META[root] ?? MODULE_META.master;
}

export function AppShellRouter({
  session,
  children,
}: {
  session: ShellSession;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const segments = useSelectedLayoutSegments();
  const headerMeta = useMemo(() => resolveHeaderMeta(segments), [segments]);
  const canReturnToModules = segments[0] !== "branch" && segments.length > 1;
  const [loggingOut, setLoggingOut] = useState(false);

  const roleCfg = getRoleColor(session.roleCode);
  // Roles de una sola tarea (repartidor, mostrador): fuera de sus pantallas, de vuelta a su home.
  const focused = focusedRoutesFor(session.roleCode, session.globalRoles) !== null;
  // Usuario de barbería: las pantallas de paquetería no son suyas, va a su agenda.
  const barbershopOnly = isBarbershopOnly(session.roleCode, session.globalRoles, session.branches);
  // La barbería no es del Master: entrar por URL lo devuelve a su centro.
  const barbershopDenied =
    pathname.startsWith(BARBERSHOP_HOME) && !canSeeBarbershop(session.roleCode, session.globalRoles, session.branches);
  const routeAllowed =
    isRouteAllowedForRole(session.roleCode, session.globalRoles, pathname) &&
    !(barbershopOnly && isCargoOnlyRoute(pathname)) &&
    !barbershopDenied;
  useEffect(() => {
    if (!routeAllowed) router.replace(barbershopOnly ? BARBERSHOP_HOME : resolveRoleHome(session.roleCode, session.globalRoles));
  }, [routeAllowed, barbershopOnly, router, session.roleCode, session.globalRoles]);

  // Apply this user's stored theme once the session is known — useLayoutEffect
  // (no useEffect) porque el login es una navegación cliente (router.push, no
  // reload): el script pre-paint de layout.tsx no vuelve a correr, así que
  // este es el único punto donde se corrige el tema antes de que el usuario
  // vea el primer paint del shell real. useEffect deja un frame con el tema
  // del usuario anterior (terminal compartida); useLayoutEffect corre
  // sincrónico ANTES de que el navegador pinte.
  useLayoutEffect(() => {
    applyUserTheme(session.userId, session.themePreference);
  }, [session.userId, session.themePreference]);

  const handleLogout = useCallback(async () => {
    setLoggingOut(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* redirect anyway */
    } finally {
      // Navegación dura: descarta el estado en memoria del SPA (caches de
      // CSRF/sesión) en lugar de mantener el shell vivo con datos del usuario.
      window.location.assign("/login");
    }
  }, []);

  // Refs espejo para que el efecto del heartbeat NO dependa de pathname/segments:
  // antes se destruía y recreaba en cada navegación, disparando un heartbeat
  // inmediato por página visitada (mismo fix que ya tenía pos-shell).
  const pathnameRef = useRef(pathname);
  const moduleRef = useRef(segments[0] ?? "app");
  pathnameRef.current = pathname;
  moduleRef.current = segments[0] ?? "app";

  useEffect(() => {
    let stopped = false;

    const sendHeartbeat = async () => {
      try {
        const response = await apiFetch("/api/auth/heartbeat", {
          method: "POST",
          body: JSON.stringify({
            branchId: session.primaryBranchId,
            currentPath: pathnameRef.current,
            currentModule: moduleRef.current,
          }),
        });
        if (!stopped && response.status === 401) {
          router.replace("/login");
        }
      } catch {
        /* presence is best-effort */
      }
    };

    let lastBeat = 0;

    const maybeSendHeartbeat = (minGapMs = 0) => {
      if (stopped) return;
      if (document.hidden) return;
      if (Date.now() - lastBeat < minGapMs) return;
      lastBeat = Date.now();
      void sendHeartbeat();
    };

    maybeSendHeartbeat();
    const interval = window.setInterval(() => maybeSendHeartbeat(), 120_000);
    const onFocus = () => maybeSendHeartbeat(5_000);
    window.addEventListener("focus", onFocus);

    return () => {
      stopped = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [router, session.primaryBranchId]);

  return (
    <div className="flex min-h-screen bg-[var(--color-page-bg)]">
      <AppSidebar
        roleCode={session.roleCode}
        globalRoles={session.globalRoles}
        branchMemberships={session.branchMemberships}
        effectiveCapabilities={session.effectiveCapabilities}
        branchIds={session.branchIds}
        primaryBranchId={session.primaryBranchId}
        branches={session.branches}
        username={session.username}
        userId={session.userId}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* ── Sticky top header ── */}
        <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-surface)_88%,transparent)] shadow-[var(--shadow-xs)] backdrop-blur-md">
          {/* Hilo del rol: color plano, para saber de un vistazo con qué permiso se está trabajando. */}
          <div
            className="h-[2px]"
            style={{ background: `var(--color-${roleCfg.cssPrefix}-500)` }}
          />

          <div className="flex min-h-[3.5rem] items-center justify-between gap-4 px-5 py-2.5 lg:px-8">
            {/* Left — back btn + title */}
            <div className="ml-12 flex min-w-0 flex-1 items-center gap-3 md:ml-0">
              {canReturnToModules && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  title="Volver a modulos"
                  onClick={() => router.push(`/app/${segments[0]}` as Route)}
                  icon={<ChevronLeft className="h-4 w-4" />}
                >
                  <span className="sr-only">Volver a modulos</span>
                </Button>
              )}

              {/* Role icon dot */}
              <div
                className="hidden h-8 w-8 items-center justify-center rounded-lg sm:flex flex-shrink-0"
                style={{
                  background: `color-mix(in srgb, var(--color-${roleCfg.cssPrefix}-100) 70%, transparent)`,
                }}
              >
                <div
                  className="h-3 w-3 rounded-full"
                  style={{ background: `var(--color-${roleCfg.cssPrefix}-500)` }}
                />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {/* En línea: las reglas globales de h1 (29px y text-wrap:balance)
                      le ganan a las clases y partían el título de la barra en dos. */}
                  <h1
                    className="truncate font-bold text-[var(--color-text)]"
                    style={{ fontSize: "1.0625rem", lineHeight: 1.25, whiteSpace: "nowrap" }}
                  >
                    {headerMeta.title}
                  </h1>
                  {/* Sin repetir: en Mostrador el título ya decía "Mostrador". */}
                  {getRoleColor(session.roleCode).label !== headerMeta.title && (
                    <span className="hidden sm:inline-flex">
                      <RoleBadge roleCode={session.roleCode} size="sm" />
                    </span>
                  )}
                </div>
                <p className="hidden truncate text-xs text-[var(--color-text-muted)] md:block leading-tight">
                  {headerMeta.subtitle}
                </p>
              </div>
            </div>

            {/* Right — branch selector + theme toggle + user + logout */}
            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              {/* En el teléfono le roba el ancho al título; la sucursal es una sola en Nicaragua.
                  A los roles de una sola tarea no se les muestra. */}
              <div className={focused ? "hidden" : "hidden sm:block"}>
                <BranchSelector
                  branchIds={session.branchIds}
                  primaryBranchId={session.primaryBranchId}
                />
              </div>

              {/* Username chip */}
              <div className="hidden max-w-[140px] truncate rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2.5 py-1.5 lg:flex items-center gap-2">
                <div
                  className="h-5 w-5 rounded-full flex items-center justify-center text-[0.5625rem] font-bold text-white flex-shrink-0"
                  style={{ background: `var(--color-${roleCfg.cssPrefix}-600)` }}
                >
                  {session.username.charAt(0).toUpperCase()}
                </div>
                <span className="text-xs text-[var(--color-text-muted)] truncate">{session.username}</span>
              </div>

              {/* Logout */}
              <Button
                variant="ghost"
                size="sm"
                type="button"
                disabled={loggingOut}
                onClick={handleLogout}
                title="Cerrar sesion"
                className="text-[var(--color-text-soft)] hover:text-[var(--color-danger-600)] hover:bg-[var(--color-danger-50)]"
                icon={<LogOut className="h-4 w-4" />}
              >
                <span className="hidden sm:inline text-xs">{loggingOut ? "Saliendo..." : "Salir"}</span>
              </Button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-8 animate-fade-in-up">
          {routeAllowed ? children : null}
        </main>

        <AppFooter />
      </div>
    </div>
  );
}
