import { getCurrentSession } from "@/modules/auth/service";
import { assertAuthenticated } from "@/modules/auth/access";
import { getBranchIdsWithCapability, isPrivilegedGlobal } from "@/modules/rbac/guards";
import { CAPABILITIES } from "@/modules/rbac/policies";
import { toHttpErrorResponse } from "@/lib/http";
import { ok, fail } from "@/lib/api/response";
import { listDeliveryQueue } from "@/contexts/delivery";

/** Cola del repartidor: paradas (una por cliente) en orden de ruta sugerida. `delivery.lastmile`. */
export async function GET(request: Request) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);
    const global = isPrivilegedGlobal(session);
    const branchIds = global ? null : getBranchIdsWithCapability(session, CAPABILITIES.DELIVERY_LASTMILE);
    if (branchIds && branchIds.length === 0) return fail("FORBIDDEN", "Sin acceso al reparto", 403);
    // GPS del repartidor (opcional): fuera de rango o ausente = sin punto de partida.
    const sp = new URL(request.url).searchParams;
    const lat = Number(sp.get("lat"));
    const lng = Number(sp.get("lng"));
    const start = sp.has("lat") && sp.has("lng") && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
    return ok(await listDeliveryQueue(branchIds, start));
  } catch (error) {
    return toHttpErrorResponse(error);
  }
}
