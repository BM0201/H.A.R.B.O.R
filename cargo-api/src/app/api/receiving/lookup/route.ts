import { getCurrentSession } from "@/modules/auth/service";
import { assertAuthenticated } from "@/modules/auth/access";
import { hasCapabilityInAnyAssignedBranch, isPrivilegedGlobal } from "@/modules/rbac/guards";
import { toHttpErrorResponse } from "@/lib/http";
import { ok, fail } from "@/lib/api/response";
import { receiving } from "@/contexts/receiving";
import { RECEIVING_CAPS } from "@/modules/receiving/http-helpers";

/**
 * HARBOR — ¿Este tracking ya entró? Es el segundo momento de la recepción: el
 * paquete se confirmó en Doral y ahora, al llegar a Nicaragua, se vuelve a
 * escanear para pesarlo. Solo lee.
 */
export async function GET(request: Request) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);

    if (!isPrivilegedGlobal(session) && !hasCapabilityInAnyAssignedBranch(session, RECEIVING_CAPS.RECEIVE)) {
      return fail("FORBIDDEN", "Sin permiso de recepcion", 403);
    }

    const tracking = new URL(request.url).searchParams.get("tracking") ?? "";
    if (tracking.trim().length < 3) return fail("VALIDATION_ERROR", "Falta el tracking", 400);

    return ok({ found: await receiving.findReceived(tracking) });
  } catch (error) {
    return toHttpErrorResponse(error);
  }
}
