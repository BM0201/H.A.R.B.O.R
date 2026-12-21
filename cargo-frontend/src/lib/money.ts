/**
 * Dinero del día separado por moneda.
 *
 * El flete se cotiza en dólares y la barbería en córdobas. Sumarlos da un
 * número que no es ni lo uno ni lo otro, así que cada una se muestra aparte.
 */
export type MoneyByCurrency = { NIO: number; USD: number };

export const CERO_CORDOBAS = "C$0.00";

/** "C$150.00 · $33.00"; solo la moneda que tenga monto, y C$0.00 si no hubo nada. */
export function formatMoneyByCurrency(c: MoneyByCurrency | null | undefined): string {
  if (!c) return CERO_CORDOBAS;
  const partes = [c.NIO > 0 ? `C$${c.NIO.toFixed(2)}` : null, c.USD > 0 ? `$${c.USD.toFixed(2)}` : null];
  const vivas = partes.filter((p): p is string => p !== null);
  return vivas.length ? vivas.join(" · ") : CERO_CORDOBAS;
}
