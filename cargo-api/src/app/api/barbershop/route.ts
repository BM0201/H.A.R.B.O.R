import { getCurrentSession } from "@/modules/auth/service";
import { assertAuthenticated } from "@/modules/auth/access";
import { ok, fail } from "@/lib/api/response";
import { canManageBarbershop, listBarbershopBranches } from "@/modules/barbershop/http";
import { listAppointments, listBarbers, listServices } from "@/modules/barbershop/service";
import { barbershopError } from "@/modules/barbershop/route-helpers";

/** Todo lo que la pantalla de barbería necesita: sucursales, servicios, quién atiende y la agenda del rango. */
export async function GET(request: Request) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);

    const url = new URL(request.url);
    const from = new Date(url.searchParams.get("from") ?? "");
    const to = new Date(url.searchParams.get("to") ?? "");
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) {
      return fail("VALIDATION_ERROR", "Rango de fechas invalido", 400);
    }

    const branches = await listBarbershopBranches(session);
    const wanted = url.searchParams.get("branchId");
    const branchId = (wanted ? branches.find((b) => b.id === wanted)?.id : branches[0]?.id) ?? null;
    if (!branchId) return ok({ branches, branchId: null, canManage: false, services: [], barbers: [], appointments: [] });

    const canManage = canManageBarbershop(session, branchId);
    const [services, barbers, appointments] = await Promise.all([
      listServices(branchId, canManage),
      listBarbers(branchId),
      listAppointments(branchId, from, to),
    ]);
    return ok({ branches, branchId, canManage, services, barbers, appointments });
  } catch (error) {
    return barbershopError(error);
  }
}
