/**
 * HARBOR — Buscar un paquete ya confirmado, por su tracking de carrier.
 *
 * La recepción tiene dos momentos y una sola pantalla: primero se confirma que
 * el paquete está en Doral (sin peso), y cuando llega a Nicaragua se vuelve a
 * escanear el mismo código para pesarlo y cotizarlo. Este caso de uso es el que
 * reconoce el segundo momento: dice si ese tracking ya entró y si falta pesarlo.
 */
import { normalizeCarrierTracking } from "@/contexts/receiving/domain/tracking-normalization";
import type { ReceivingRepository } from "@/contexts/receiving/application/ports";

export type FoundReceived = {
  id: string;
  trackingCode: string;
  status: string;
  mode: string;
  customerId: string | null;
  customerName: string | null;
  customerCode: string | null;
  weightOriginLb: number | null;
  receivedAt: string | null;
  /** lo que la pantalla tiene que hacer con él */
  next: "weigh" | "assign-owner" | "done";
};

/** Qué sigue para un paquete que ya existe. Puro: la pantalla y la prueba lo usan. */
export function nextStepFor(p: { status: string; weightOriginLb: number | null }): FoundReceived["next"] {
  if (p.status === "ORPHAN") return "assign-owner";
  return p.weightOriginLb == null ? "weigh" : "done";
}

export function createFindReceived(deps: { repo: ReceivingRepository }) {
  return async function findReceived(rawBarcode: string): Promise<FoundReceived | null> {
    const { normalized } = normalizeCarrierTracking(rawBarcode);
    if (!normalized) return null;
    const found = await deps.repo.findReceivedByNormalizedTracking(normalized);
    if (!found) return null;
    return { ...found, next: nextStepFor(found) };
  };
}
