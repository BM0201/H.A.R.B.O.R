import { getCurrentSession } from "@/modules/auth/service";
import { assertAuthenticated } from "@/modules/auth/access";
import { hasCapabilityInAnyAssignedBranch, isPrivilegedGlobal } from "@/modules/rbac/guards";
import { CAPABILITIES } from "@/modules/rbac/policies";
import { toHttpErrorResponse } from "@/lib/http";
import { ok, fail } from "@/lib/api/response";
import { findPackageRouteForStaff } from "@/modules/portal/queries";
import { lookupCarrierTracking } from "@/contexts/receiving";

/**
 * Tramo en EE.UU. (tienda → Doral) vía EasyPost, para un paquete de Harbor.
 * Aparte de GET /api/tracking para que una consulta lenta a EasyPost no frene
 * el rastreo propio. Sin EASYPOST_API_KEY → { configured: false }. `tracking.view`.
 */
export async function GET(request: Request) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);
    if (!isPrivilegedGlobal(session) && !hasCapabilityInAnyAssignedBranch(session, CAPABILITIES.TRACKING_VIEW)) {
      return fail("FORBIDDEN", "Sin permiso para rastrear paquetes", 403);
    }
    const route = await findPackageRouteForStaff(new URL(request.url).searchParams.get("q") ?? "");
    if (!route) return fail("NOT_FOUND", "No encontramos un paquete con ese código", 404);
    if (!route.originTrackingNumber) return ok({ configured: true, ok: false, message: "El paquete no tiene tracking de la tienda." });
    return ok(await lookupCarrierTracking(route.originTrackingNumber, route.originCarrier));
  } catch (error) {
    return toHttpErrorResponse(error);
  }
}
