import { z } from "zod";
import { ok, fail } from "@/lib/api/response";
import { chargeAppointment } from "@/modules/barbershop/service";
import { barbershopContext, barbershopError } from "@/modules/barbershop/route-helpers";
import { assertCanCollectPayment, CashSessionRequiredError } from "@/modules/cash-session/payment-collection-guard";

const schema = z.object({ method: z.enum(["CASH", "CARD", "TRANSFER"]).default("CASH"), branchId: z.string().cuid().optional() });

/** Cobrar la cita. Misma regla que el flete: `payment.collect` + caja abierta a nombre del usuario (409 si no). */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", "Datos invalidos", 400);
    const ctx = await barbershopContext(request, parsed.data.branchId);
    if ("error" in ctx) return ctx.error;

    const { cashSessionId } = await assertCanCollectPayment(ctx.session, ctx.branchId);
    if (!cashSessionId) return fail("FORBIDDEN", "Un supervisor no cobra. Usa un usuario con caja.", 403);

    const { id } = await context.params;
    return ok(await chargeAppointment({ appointmentId: id, branchId: ctx.branchId, actorUserId: ctx.session.userId, cashSessionId, method: parsed.data.method }));
  } catch (error) {
    if (error instanceof CashSessionRequiredError) return fail("CASH_SESSION_REQUIRED", "Abrí tu caja para poder cobrar.", 409);
    if (error instanceof Error && error.message === "FORBIDDEN_CAPABILITY") return fail("FORBIDDEN", "Sin permiso para cobrar", 403);
    return barbershopError(error);
  }
}
