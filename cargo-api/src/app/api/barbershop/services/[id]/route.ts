import { z } from "zod";
import { ok, fail } from "@/lib/api/response";
import { canManageBarbershop } from "@/modules/barbershop/http";
import { serviceUpdateSchema, updateService } from "@/modules/barbershop/service";
import { barbershopContext, barbershopError } from "@/modules/barbershop/route-helpers";

const branchParam = z.object({ branchId: z.string().cuid().optional() });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const body = await request.json();
    const parsed = serviceUpdateSchema.safeParse(body);
    const branch = branchParam.safeParse(body);
    if (!parsed.success || !branch.success) return fail("VALIDATION_ERROR", "Datos invalidos", 400);
    const ctx = await barbershopContext(request, branch.data.branchId);
    if ("error" in ctx) return ctx.error;
    if (!canManageBarbershop(ctx.session, ctx.branchId)) return fail("FORBIDDEN", "Solo el admin de la barbería edita servicios", 403);

    const { id } = await context.params;
    await updateService(id, ctx.branchId, parsed.data, ctx.session.userId);
    return ok({ id });
  } catch (error) {
    return barbershopError(error);
  }
}
