import { getCurrentSession } from "@/modules/auth/service";
import { assertAuthenticated } from "@/modules/auth/access";
import { requireCsrf } from "@/modules/security/csrf";
import { toHttpErrorResponse } from "@/lib/http";
import { ok, fail } from "@/lib/api/response";
import { receiving, manualPackageSchema, DuplicateTrackingError } from "@/contexts/receiving";
import { NoApplicableRateError } from "@/contexts/rating";
import { getCustomer, canEditCustomers } from "@/contexts/customers";
import { CAPABILITIES } from "@/modules/rbac/policies";
import { hasCapabilityInAnyAssignedBranch } from "@/modules/rbac/guards";

/**
 * Entrada MANUAL de carga a un casillero — no hay conexión con la bodega de
 * Miami, así que el paquete se teclea acá: modalidad, peso y (si se sabe) el
 * tracking del carrier. Reutiliza la recepción: cotiza, deja timeline y avisa.
 *
 * Teclear el peso fija lo que se cobra. Pueden: mostrador (`customer.edit`, decisión
 * del dueño 2026-12-11), quien ya pesa (`package.measure`)
 * y quien ya mueve etapas a mano (`package.status.override`, admin de sucursal).
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);
    await requireCsrf(request, session);

    if (
      !canEditCustomers(session) &&
      !hasCapabilityInAnyAssignedBranch(session, CAPABILITIES.PACKAGE_MEASURE) &&
      !hasCapabilityInAnyAssignedBranch(session, CAPABILITIES.PACKAGE_STATUS_OVERRIDE)
    ) {
      return fail("FORBIDDEN", "Sin permiso para registrar carga a mano", 403);
    }

    const { id } = await context.params;
    const parsed = manualPackageSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", "Datos invalidos", 400, parsed.error.flatten());

    const customer = await getCustomer(id);
    if (!customer.isActive) return fail("CONFLICT", "Ese casillero está desactivado", 409);

    await receiving.receivePackage({
      rawBarcode: parsed.data.carrierTracking ?? "",
      manualCustomerId: id,
      declaredMode: parsed.data.mode,
      originBranchId: session.primaryBranchId ?? null,
      declaredValue: parsed.data.declaredValue ?? null,
      receivedByUserId: session.userId,
      weightOriginLb: parsed.data.weightOriginLb ?? null,
      weightSource: "MANUAL",
    });

    return ok(await getCustomer(id), 201);
  } catch (error) {
    if (error instanceof DuplicateTrackingError) {
      return fail("DUPLICATE_ORIGIN_TRACKING", `Ese tracking ya está registrado (${error.existingTrackingCode})`, 409);
    }
    if (error instanceof NoApplicableRateError) {
      return fail("NO_APPLICABLE_RATE", "No hay tarifa vigente para esa modalidad", 422);
    }
    return toHttpErrorResponse(error);
  }
}
