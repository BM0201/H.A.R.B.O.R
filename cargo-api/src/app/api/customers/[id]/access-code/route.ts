import { getCurrentSession } from "@/modules/auth/service";
import { assertAuthenticated } from "@/modules/auth/access";
import { requireCsrf } from "@/modules/security/csrf";
import { toHttpErrorResponse } from "@/lib/http";
import { ok, fail } from "@/lib/api/response";
import { canManageAccessCodes, issueAccessCode } from "@/contexts/customers";

/**
 * Genera un código personal nuevo para el portal (reemplaza el anterior). Lo usa
 * el admin de sucursal al crear el casillero o cuando el cliente lo olvida.
 * Caja y mostrador NO pueden (`customer.access_code.manage`).
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);
    await requireCsrf(request, session);
    if (!canManageAccessCodes(session)) {
      return fail("FORBIDDEN", "Solo el administrador de sucursal genera códigos de acceso", 403);
    }
    const { id } = await context.params;
    const res = ok(await issueAccessCode(id, session.userId));
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (error) {
    return toHttpErrorResponse(error);
  }
}
