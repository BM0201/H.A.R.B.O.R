import { getCurrentSession } from "@/modules/auth/service";
import { assertAuthenticated } from "@/modules/auth/access";
import { requireCsrf } from "@/modules/security/csrf";
import { toHttpErrorResponse } from "@/lib/http";
import { ok, fail } from "@/lib/api/response";
import {
  listCustomers,
  createCustomer,
  createCustomerSchema,
  listCustomersQuerySchema,
  canViewCustomers,
  canCreateCustomers,
  canManageAccessCodes,
  issueAccessCode,
  getCustomer,
  InvalidLocationError,
} from "@/contexts/customers";

/** Casilleros. Ver: `customer.view`. Alta: `customer.create` (el código NIC-xxxxx lo asigna el servidor). */
export async function GET(request: Request) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);
    if (!canViewCustomers(session)) return fail("FORBIDDEN", "Sin permiso para ver casilleros", 403);

    const { searchParams } = new URL(request.url);
    const parsed = listCustomersQuerySchema.safeParse({
      q: searchParams.get("q") ?? undefined,
      includeInactive: searchParams.get("includeInactive") ?? undefined,
    });
    if (!parsed.success) return fail("VALIDATION_ERROR", "Query invalida", 400, parsed.error.flatten());

    return ok(await listCustomers(parsed.data));
  } catch (error) {
    return toHttpErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentSession();
    assertAuthenticated(session);
    await requireCsrf(request, session);
    if (!canCreateCustomers(session)) return fail("FORBIDDEN", "Sin permiso para crear casilleros (customer.create)", 403);

    const parsed = createCustomerSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", "Datos invalidos", 400, parsed.error.flatten());

    const created = await createCustomer(parsed.data, session.userId);
    if (!canManageAccessCodes(session)) return ok({ ...created, accessCode: null }, 201);
    const { code } = await issueAccessCode(created.id, session.userId);
    return ok({ ...(await getCustomer(created.id)), accessCode: code }, 201);
  } catch (error) {
    if (error instanceof InvalidLocationError) return fail("VALIDATION_ERROR", error.userMessage, 400);
    return toHttpErrorResponse(error);
  }
}
