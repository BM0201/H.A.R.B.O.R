"use client";

import Link from "next/link";
import type { Route } from "next";
import { CashSessionPanel } from "@/components/cash-session/cash-session-panel";
import { ScreenNotice } from "@/components/ui/screen-notice";
import { GastosLocalesPanel } from "@/components/cash-session/gastos-locales-panel";
import { useSession } from "@/lib/client/session";
import { getActiveBranchId } from "@/lib/client/active-branch";

/**
 * FASE 3 (UX): pantalla "Caja".
 * Solo se encarga del control de la sesión de caja física:
 * abrir, conciliar y cerrar la caja del día. El cobro de los paquetes
 * se hace en el Mostrador, junto con la entrega.
 */
export default function BranchCashPage() {
  const sessionState = useSession();

  if (sessionState.status === "loading") {
    return <p className="text-[var(--color-text-muted)] animate-pulse">Cargando…</p>;
  }
  if (sessionState.status !== "authenticated") {
    return <ScreenNotice
        title="Tu sesión ya no está activa"
        description="Volvé a entrar para seguir trabajando."
        tone="warning"
      />;
  }

  const branchId = getActiveBranchId(sessionState.session.branchIds, sessionState.session.primaryBranchId);
  if (!branchId) {
    return <ScreenNotice
        title="Esta pantalla es de una sucursal"
        description="Tu usuario no tiene ninguna asignada, así que no hay caja ni movimientos que mostrar. Pedile a un administrador que te asigne la sucursal donde trabajás."
      />;
  }

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-[var(--color-text)]">Caja</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          {/* Mandaba a una pantalla «Cobros» que no existe: se cobra en el Mostrador. */}
          Abre, concilia y cierra la sesión de la caja física. El cobro de los paquetes se hace en el{" "}
          <Link href={"/app/branch/dispatch" as Route} className="font-semibold underline">Mostrador</Link>.
        </p>
      </div>
      <CashSessionPanel branchId={branchId} />
      <GastosLocalesPanel branchId={branchId} />
    </section>
  );
}
