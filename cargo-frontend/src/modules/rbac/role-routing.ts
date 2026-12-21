import type { Route } from "next";

export type AppRoleCode =
  | "SYSTEM_ADMIN"
  | "OWNER"
  | "MASTER"
  | "BRANCH_ADMIN"
  | "COUNTER"
  | "CASHIER"
  | "WAREHOUSE_ORIGIN"
  | "WAREHOUSE_DESTINATION"
  | "COURIER"
  | "ACCOUNTANT"
  | string;

export function isSystemAdminRole(roleCode: string, globalRoles?: readonly string[]) {
  return roleCode === "SYSTEM_ADMIN" || Boolean(globalRoles?.includes("SYSTEM_ADMIN"));
}

export function isOwnerRole(roleCode: string, globalRoles?: readonly string[]) {
  return roleCode === "OWNER" || Boolean(globalRoles?.includes("OWNER"));
}

export function isMasterRole(roleCode: string, globalRoles?: readonly string[]) {
  return roleCode === "MASTER" || Boolean(globalRoles?.includes("MASTER"));
}

/** Contador — rol global de solo-contabilidad. */
export function isAccountantRole(roleCode: string, globalRoles?: readonly string[]) {
  return roleCode === "ACCOUNTANT" || Boolean(globalRoles?.includes("ACCOUNTANT"));
}

/** OWNER has at least MASTER-level access */
export function isMasterOrAbove(roleCode: string, globalRoles?: readonly string[]) {
  return isMasterRole(roleCode, globalRoles) || isOwnerRole(roleCode, globalRoles) || isSystemAdminRole(roleCode, globalRoles);
}

export function resolveRoleHome(roleCode: AppRoleCode, globalRoles: readonly string[] = []): Route {
  if (isSystemAdminRole(roleCode, globalRoles)) return "/app/system-admin";
  if (isOwnerRole(roleCode, globalRoles)) return "/app/owner";
  if (isMasterRole(roleCode, globalRoles)) return "/app/master";
  // Contador: aterriza directamente en Finanzas & Contabilidad (única área que ve).
  if (isAccountantRole(roleCode, globalRoles)) return "/app/master/finance";

  // PASO R.5 — cada rol de sucursal aterriza en SU pantalla, no en un
  // /app/branch genérico con una caja registradora de ferretería.
  switch (roleCode) {
    case "BRANCH_ADMIN":
      return "/app/branch";
    case "CASHIER":
      return "/app/branch/cash";
    case "COUNTER":
      return "/app/branch/dispatch";
    case "WAREHOUSE_ORIGIN":
      return "/app/warehouse/receiving";
    case "WAREHOUSE_DESTINATION":
      return "/app/branch/arrivals";
    case "COURIER":
      return "/app/delivery";
  }

  // Red para roles desconocidos — no debería alcanzarse; deja rastro.
  if (typeof console !== "undefined") {
    console.warn(`[resolveRoleHome] rol sin home declarado: ${roleCode} → /app/branch`);
  }
  return "/app/branch";
}

/**
 * Roles de una sola tarea: ven SOLO sus pantallas, aunque escriban otra URL.
 * El repartidor: su reparto. El mostrador: entregar, casilleros, rastreo y su caja.
 * null = el rol no está acotado (decide el menú por capacidades).
 */
const FOCUSED_ROUTES: Record<string, readonly string[]> = {
  COURIER: ["/app/delivery"],
  COUNTER: ["/app/branch/dispatch", "/app/customers", "/app/tracking", "/app/branch/cash", "/app/barbershop"],
};
const ALWAYS_ALLOWED = ["/app/change-password", "/app/account"];

export function focusedRoutesFor(roleCode: AppRoleCode, globalRoles: readonly string[] = []): readonly string[] | null {
  // Un rol global (master, dueño, admin, contador) nunca queda acotado por tener además un rol de sucursal.
  if (isMasterOrAbove(roleCode, globalRoles) || isAccountantRole(roleCode, globalRoles)) return null;
  return FOCUSED_ROUTES[roleCode] ?? null;
}

export function isRouteAllowedForRole(roleCode: AppRoleCode, globalRoles: readonly string[], pathname: string): boolean {
  const routes = focusedRoutesFor(roleCode, globalRoles);
  if (!routes) return true;
  return [...routes, ...ALWAYS_ALLOWED].some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

/* ── Sucursales de otra categoría (barbería) ── */

/** Pantallas que solo tienen sentido en una sucursal de paquetería. */
const CARGO_ONLY_ROUTES = [
  "/app/customers",
  "/app/warehouse",
  "/app/branch/dispatch",
  "/app/branch/arrivals",
  "/app/delivery",
  "/app/tracking",
  "/app/shipments",
  "/app/customs",
];

export const BARBERSHOP_HOME: Route = "/app/barbershop";

type BranchLike = { category?: string };

export function hasBarbershop(branches?: readonly BranchLike[]): boolean {
  return Boolean(branches?.some((b) => b.category === "BARBERSHOP"));
}

/**
 * La barbería es de su sucursal, no del Master: dirige la paquetería y no la ve
 * ni en el menú ni por URL. Dueño y admin del sistema sí.
 */
export function canSeeBarbershop(roleCode: string, globalRoles: readonly string[] = [], branches?: readonly BranchLike[]): boolean {
  if (isMasterRole(roleCode, globalRoles)) return false;
  if (isOwnerRole(roleCode, globalRoles) || isSystemAdminRole(roleCode, globalRoles)) return true;
  return hasBarbershop(branches);
}

/** Usuario de sucursal cuyas sucursales son TODAS barberías: no ve nada de paquetería. */
export function isBarbershopOnly(roleCode: AppRoleCode, globalRoles: readonly string[], branches?: readonly BranchLike[]): boolean {
  if (isMasterOrAbove(roleCode, globalRoles) || isAccountantRole(roleCode, globalRoles)) return false;
  return Boolean(branches?.length) && (branches as readonly BranchLike[]).every((b) => b.category === "BARBERSHOP");
}

export function isCargoOnlyRoute(pathname: string): boolean {
  return CARGO_ONLY_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}
