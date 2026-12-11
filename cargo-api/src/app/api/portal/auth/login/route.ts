import { z } from "zod";
import { ok, fail } from "@/lib/api/response";
import { getClientIp } from "@/lib/client-ip";
import { loginWithAccessCode } from "@/modules/portal/service";

export const dynamic = "force-dynamic";

/**
 * Portal: entrar con número de casillero + código personal. Éxito → cookie de
 * sesión de portal. Casillero inexistente → misma respuesta (no revela nada).
 */
const schema = z.object({
  casillero: z.string().min(3).max(32),
  code: z.string().min(4).max(16),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("BAD_CREDENTIALS", "Casillero o código incorrecto.", 401);

  const result = await loginWithAccessCode({
    casilleroCode: parsed.data.casillero,
    accessCode: parsed.data.code,
    ip: getClientIp(request),
    userAgent: request.headers.get("user-agent") ?? undefined,
  });

  if (!result.ok) {
    return result.reason === "LOCKED"
      ? fail("LOCKED", "Demasiados intentos. Esperá 15 minutos o pedí un código nuevo en la sucursal.", 429)
      : fail("BAD_CREDENTIALS", "Casillero o código incorrecto.", 401);
  }
  return ok({ casillero: result.customerCode, redirectTo: "/portal/casillero" });
}
