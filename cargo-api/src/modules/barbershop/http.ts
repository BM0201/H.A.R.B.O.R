/**
 * Barbería — autorización de los route handlers. Ver/agendar exige
 * `customer.view` en ESA sucursal (mostrador y admin); el catálogo de servicios
 * lo edita el admin de la sucursal o un rol global.
 */
import type { SessionPayload } from "@/types/auth";
import { prisma } from "@/lib/prisma";
import { CAPABILITIES } from "@/modules/rbac/policies";
import { getBranchIdsWithCapability, hasBranchRole, isMaster, isOwner, isSystemAdmin } from "@/modules/rbac/guards";

/**
 * La barbería es de su sucursal, no del Master: el Master dirige la paquetería
 * y no entra aquí ni en el menú. Global que sí la ve: dueño y admin del sistema.
 */
function seesEveryBarbershop(session: SessionPayload | null): boolean {
  return isOwner(session) || isSystemAdmin(session);
}

export async function listBarbershopBranches(session: SessionPayload) {
  if (isMaster(session)) return [];
  return prisma.branch.findMany({
    where: {
      category: "BARBERSHOP",
      isActive: true,
      ...(seesEveryBarbershop(session) ? {} : { id: { in: getBranchIdsWithCapability(session, CAPABILITIES.CUSTOMER_VIEW) } }),
    },
    select: { id: true, code: true, name: true },
    orderBy: { name: "asc" },
  });
}

/** La barbería pedida (si el usuario la puede ver) o la primera que le toca. null = no tiene ninguna. */
export async function resolveBarbershopBranch(session: SessionPayload, provided?: string | null): Promise<string | null> {
  const branches = await listBarbershopBranches(session);
  if (provided) return branches.some((b) => b.id === provided) ? provided : null;
  return branches[0]?.id ?? null;
}

export function canManageBarbershop(session: SessionPayload, branchId: string): boolean {
  if (isMaster(session)) return false;
  return seesEveryBarbershop(session) || hasBranchRole(session, branchId, ["BRANCH_ADMIN"]);
}
