/**
 * Código personal del portal: el cliente entra con su casillero (NIC-00012) +
 * este código. 6 dígitos (fácil de dictar y de teclear en el teléfono); la
 * fuerza bruta la frena el bloqueo por intentos, no el largo.
 */
export const ACCESS_CODE_LENGTH = 6;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;

/** Quita espacios y guiones que el cliente pueda teclear ("482 913" → "482913"). */
export function normalizeAccessCode(input: string | null | undefined): string {
  return (input ?? "").replace(/[\s-]+/g, "");
}

export function isWellFormedAccessCode(input: string | null | undefined): boolean {
  return new RegExp(`^\\d{${ACCESS_CODE_LENGTH}}$`).test(normalizeAccessCode(input));
}

/** Dígitos aleatorios → código. `randomDigit` se inyecta (crypto en infraestructura). */
export function buildAccessCode(randomDigit: () => number): string {
  return Array.from({ length: ACCESS_CODE_LENGTH }, () => {
    const d = randomDigit();
    if (!Number.isInteger(d) || d < 0 || d > 9) throw new Error("dígito inválido");
    return String(d);
  }).join("");
}

/** Tras un intento fallido: cuántos lleva y si queda bloqueado (y hasta cuándo). */
export function afterFailedAttempt(failedSoFar: number, now: Date): { failedAttempts: number; lockedUntil: Date | null } {
  const failed = failedSoFar + 1;
  if (failed >= MAX_FAILED_ATTEMPTS) {
    return { failedAttempts: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) };
  }
  return { failedAttempts: failed, lockedUntil: null };
}
