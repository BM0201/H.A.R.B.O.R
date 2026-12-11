import { ok, fail } from "@/lib/api/response";
import { bookAppointment, bookSchema } from "@/modules/barbershop/service";
import { barbershopContext, barbershopError } from "@/modules/barbershop/route-helpers";
import { canCreateCustomers } from "@/contexts/customers";

export async function POST(request: Request) {
  try {
    const parsed = bookSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", "Datos invalidos", 400, parsed.error.flatten());
    const ctx = await barbershopContext(request, parsed.data.branchId);
    if ("error" in ctx) return ctx.error;
    if (parsed.data.newCustomer && !canCreateCustomers(ctx.session)) return fail("FORBIDDEN", "Sin permiso para crear clientes", 403);

    return ok({ id: await bookAppointment(ctx.branchId, parsed.data, ctx.session.userId) }, 201);
  } catch (error) {
    return barbershopError(error);
  }
}
