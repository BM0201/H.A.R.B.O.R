/**
 * Contexto `customers` — API pública. Casilleros: código NIC-xxxxx automático,
 * nombre + teléfono (WhatsApp), retiro en bodega o entrega a domicilio, y la
 * dirección de envío de Doral — la misma para todos.
 *
 * Nada de src/contexts/customers/{domain,application,infrastructure,interfaces}
 * se importa directamente desde afuera (enforced en CI).
 */
export { nextCasilleroCode, CASILLERO_PREFIX } from "@/contexts/customers/domain/casillero-code";
export {
  ORIGIN_ADDRESS_SETTING_KEY,
  parseOriginAddress,
  shippingAddressFor,
  compactName,
  type OriginAddress,
  type ShippingAddress,
} from "@/contexts/customers/domain/mailbox-address";
export { whatsappUrl, phoneDigits, phoneLast4 } from "@/contexts/customers/domain/phone";
export { parseLocation, type LatLng } from "@/contexts/customers/domain/location";
export {
  normalizeAccessCode,
  isWellFormedAccessCode,
  afterFailedAttempt,
  MAX_FAILED_ATTEMPTS,
  LOCK_MINUTES,
} from "@/contexts/customers/domain/access-code";

export {
  listCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
  issueAccessCode,
  readOriginAddress,
  DeliveryAddressRequiredError,
  InvalidLocationError,
  WAITING_STATUSES,
  READY_STATUSES,
} from "@/contexts/customers/infrastructure/customer-service";
export {
  createCustomerSchema,
  updateCustomerSchema,
  listCustomersQuerySchema,
  type CreateCustomerDTO,
  type UpdateCustomerDTO,
} from "@/contexts/customers/interfaces/dto";
export {
  canViewCustomers,
  canCreateCustomers,
  canEditCustomers,
  canManageAccessCodes,
} from "@/contexts/customers/interfaces/access";
