/**
 * Número de casillero: `NIC-` + correlativo de 5 dígitos (NIC-00001). Pasado
 * NIC-99999 sigue creciendo (NIC-100000) — nunca se trunca ni se recicla.
 */
export const CASILLERO_PREFIX = "NIC-";
const PAD = 5;

/** Siguiente código a partir del mayor correlativo emitido (null = ninguno). */
export function nextCasilleroCode(maxNumber: number | null): string {
  if (maxNumber != null && (!Number.isInteger(maxNumber) || maxNumber < 0)) {
    throw new Error(`Correlativo de casillero inválido: ${maxNumber}`);
  }
  return `${CASILLERO_PREFIX}${String((maxNumber ?? 0) + 1).padStart(PAD, "0")}`;
}
