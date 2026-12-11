import { getCurrentSession } from "@/modules/auth/service";
import { assertAuthenticated } from "@/modules/auth/access";
import { hasCapabilityInAnyAssignedBranch, isPrivilegedGlobal } from "@/modules/rbac/guards";
import { CAPABILITIES } from "@/modules/rbac/policies";
import { toHttpErrorResponse } from "@/lib/http";
import { ok, fail } from "@/lib/api/response";
import { findPackageRouteForStaff } from "@/modules/portal/queries";

/** Rastrear un paquete por código Harbor o tracking del carrier. `tracking.view`. */
export async function GET(request: Request) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);
    if (!isPrivilegedGlobal(session) && !hasCapabilityInAnyAssignedBranch(session, CAPABILITIES.TRACKING_VIEW)) {
      return fail("FORBIDDEN", "Sin permiso para rastrear paquetes", 403);
    }
    const q = new URL(request.url).searchParams.get("q") ?? "";
    const route = await findPackageRouteForStaff(q);
    if (!route) return fail("NOT_FOUND", "No encontramos un paquete con ese código", 404);
    return ok(route);
  } catch (error) {
    return toHttpErrorResponse(error);
  }
}
