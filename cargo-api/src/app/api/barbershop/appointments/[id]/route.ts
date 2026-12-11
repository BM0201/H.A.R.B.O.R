import { z } from "zod";
import { ok, fail } from "@/lib/api/response";
import { closeAppointment } from "@/modules/barbershop/service";
import { barbershopContext, barbershopError } from "@/modules/barbershop/route-helpers";

const schema = z.object({ status: z.enum(["CANCELLED", "NO_SHOW"]), branchId: z.string().cuid().optional() });

/** Cancelar una cita o marcar que el cliente no vino. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", "Datos invalidos", 400);
    const ctx = await barbershopContext(request, parsed.data.branchId);
    if ("error" in ctx) return ctx.error;

    const { id } = await context.params;
    await closeAppointment(id, ctx.branchId, parsed.data.status, ctx.session.userId);
    return ok({ id });
  } catch (error) {
    return barbershopError(error);
  }
}
