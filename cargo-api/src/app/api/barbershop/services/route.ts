import { ok, fail } from "@/lib/api/response";
import { canManageBarbershop } from "@/modules/barbershop/http";
import { createService, serviceSchema } from "@/modules/barbershop/service";
import { barbershopContext, barbershopError } from "@/modules/barbershop/route-helpers";

export async function POST(request: Request) {
  try {
    const parsed = serviceSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", "Datos invalidos", 400, parsed.error.flatten());
    const ctx = await barbershopContext(request, parsed.data.branchId);
    if ("error" in ctx) return ctx.error;
    if (!canManageBarbershop(ctx.session, ctx.branchId)) return fail("FORBIDDEN", "Solo el admin de la barbería edita servicios", 403);

    return ok({ id: await createService(ctx.branchId, parsed.data, ctx.session.userId) }, 201);
  } catch (error) {
    return barbershopError(error);
  }
}
