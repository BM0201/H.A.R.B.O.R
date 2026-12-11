/**
 * Autorización de los route handlers de casilleros. Global privilegiado o la
 * capacidad en alguna sucursal asignada (el casillero no pertenece a una sucursal).
 */
import type { SessionPayload } from "@/types/auth";
import { CAPABILITIES } from "@/modules/rbac/policies";
import { hasCapabilityInAnyAssignedBranch, isPrivilegedGlobal } from "@/modules/rbac/guards";

const can = (cap: (typeof CAPABILITIES)[keyof typeof CAPABILITIES]) => (session: SessionPayload) =>
  isPrivilegedGlobal(session) || hasCapabilityInAnyAssignedBranch(session, cap);

export const canViewCustomers = can(CAPABILITIES.CUSTOMER_VIEW);
export const canCreateCustomers = can(CAPABILITIES.CUSTOMER_CREATE);
export const canEditCustomers = can(CAPABILITIES.CUSTOMER_EDIT);
/** Ver/generar el código personal del portal: admin de sucursal y roles globales, nunca caja ni mostrador. */
export const canManageAccessCodes = can(CAPABILITIES.CUSTOMER_ACCESS_CODE_MANAGE);
