import { getCurrentSession } from "@/modules/auth/service";
import { assertAuthenticated } from "@/modules/auth/access";
import { requireCsrf } from "@/modules/security/csrf";
import { toHttpErrorResponse } from "@/lib/http";
import { ok, fail } from "@/lib/api/response";
import {
  getCustomer,
  updateCustomer,
  updateCustomerSchema,
  canViewCustomers,
  canEditCustomers,
  DeliveryAddressRequiredError,
  InvalidLocationError,
} from "@/contexts/customers";

/** Ficha del casillero: datos, paquetes (con enlace al carrier), WhatsApp y su línea de destinatario en Doral. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);
    if (!canViewCustomers(session)) return fail("FORBIDDEN", "Sin permiso para ver casilleros", 403);

    const { id } = await context.params;
    return ok(await getCustomer(id));
  } catch (error) {
    return toHttpErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);
    await requireCsrf(request, session);
    if (!canEditCustomers(session)) return fail("FORBIDDEN", "Sin permiso para editar casilleros (customer.edit)", 403);

    const { id } = await context.params;
    const parsed = updateCustomerSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", "Datos invalidos", 400, parsed.error.flatten());

    return ok(await updateCustomer(id, parsed.data, session.userId));
  } catch (error) {
    if (error instanceof InvalidLocationError) return fail("VALIDATION_ERROR", error.userMessage, 400);
    if (error instanceof DeliveryAddressRequiredError) {
      return fail("VALIDATION_ERROR", "La entrega a domicilio necesita una dirección", 400);
    }
    return toHttpErrorResponse(error);
  }
}
