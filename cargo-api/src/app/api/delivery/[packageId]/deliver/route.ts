import { getCurrentSession } from "@/modules/auth/service";
import { assertAuthenticated } from "@/modules/auth/access";
import { getBranchIdsWithCapability, isPrivilegedGlobal } from "@/modules/rbac/guards";
import { CAPABILITIES } from "@/modules/rbac/policies";
import { requireCsrf } from "@/modules/security/csrf";
import { toHttpErrorResponse } from "@/lib/http";
import { ok, fail } from "@/lib/api/response";
import { markDeliveredAtHome, NotInDeliveryQueueError } from "@/contexts/delivery";

/** El repartidor marca un paquete como entregado a domicilio. `delivery.lastmile`. */
export async function POST(request: Request, context: { params: Promise<{ packageId: string }> }) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);
    await requireCsrf(request, session);
    const global = isPrivilegedGlobal(session);
    const branchIds = global ? null : getBranchIdsWithCapability(session, CAPABILITIES.DELIVERY_LASTMILE);
    if (branchIds && branchIds.length === 0) return fail("FORBIDDEN", "Sin acceso al reparto", 403);

    const { packageId } = await context.params;
    return ok(await markDeliveredAtHome(packageId, session.userId, branchIds));
  } catch (error) {
    if (error instanceof NotInDeliveryQueueError) {
      return fail("CONFLICT", "Ese paquete no está en la cola de reparto", 409);
    }
    return toHttpErrorResponse(error);
  }
}
