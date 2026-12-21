import { z } from "zod";
import { ok, fail } from "@/lib/api/response";
import { getClientIp } from "@/lib/client-ip";
import { loginWithPhoneLast4 } from "@/modules/portal/service";

export const dynamic = "force-dynamic";

/**
 * Portal: entrar con el número de casillero + los últimos 4 dígitos del
 * teléfono registrado (decisión del dueño, 2026-12-12).
 */
const schema = z.object({
  casillero: z.string().min(3).max(32),
  code: z.string().min(1).max(16),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("BAD_CREDENTIALS", "No coincide. El código son los últimos 4 dígitos del teléfono que le diste a BM Cargo.", 401);

  const result = await loginWithPhoneLast4({
    casilleroCode: parsed.data.casillero,
    code: parsed.data.code,
    ip: getClientIp(request),
    userAgent: request.headers.get("user-agent") ?? undefined,
  });

  if (!result.ok) {
    return result.reason === "LOCKED"
      ? fail("LOCKED", "Demasiados intentos. Esperá 15 minutos.", 429)
      : fail("BAD_CREDENTIALS", "No coincide. El código son los últimos 4 dígitos del teléfono que le diste a BM Cargo.", 401);
  }
  return ok({ casillero: result.customerCode, redirectTo: "/portal/casillero" });
}
