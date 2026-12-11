import type { SessionPayload } from "@/types/auth";
import { getCurrentSession } from "@/modules/auth/service";
import { assertAuthenticated } from "@/modules/auth/access";
import { requireCsrf } from "@/modules/security/csrf";
import { toHttpErrorResponse } from "@/lib/http";
import { fail } from "@/lib/api/response";
import { resolveBarbershopBranch } from "@/modules/barbershop/http";
import { BarbershopError } from "@/modules/barbershop/service";

const STATUS = { NOT_FOUND: 404, CONFLICT: 409, VALIDATION_ERROR: 400 } as const;

/** Sesión + CSRF (en escrituras) + barbería resuelta. Devuelve la respuesta de error si algo falla. */
export async function barbershopContext(request: Request, providedBranchId?: string | null, write = true) {
  const session = await getCurrentSession();
  assertAuthenticated(session);
  if (write) await requireCsrf(request, session);
  const branchId = await resolveBarbershopBranch(session, providedBranchId);
  if (!branchId) return { error: fail("FORBIDDEN", "No tenés una barbería asignada", 403) } as const;
  return { session: session as SessionPayload, branchId } as const;
}

export function barbershopError(error: unknown) {
  if (error instanceof BarbershopError) return fail(error.code, error.message, STATUS[error.code]);
  return toHttpErrorResponse(error);
}
