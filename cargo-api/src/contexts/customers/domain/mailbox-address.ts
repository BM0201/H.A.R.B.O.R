/**
 * Dirección de envío en EE.UU. — LA MISMA para todos los clientes: la bodega de
 * Doral. Lo que identifica al paquete es la línea del destinatario:
 * "AereoBMcargo BayardoMendoza" (aérea) o "MaritimoBMcargo BayardoMendoza"
 * (marítima). En Doral saben que es de BM Cargo; en Nicaragua, de quién.
 * La bodega se configura una sola vez en `SystemSetting[ORIGIN_ADDRESS_SETTING_KEY]` (JSON).
 */
export const ORIGIN_ADDRESS_SETTING_KEY = "harbor.origin_address";

export type OriginAddress = { line1: string; city: string; state: string; zip: string; phone?: string };

export type ShippingAddress = OriginAddress & {
  country: "US";
  /** Línea de destinatario para compras aéreas / marítimas de este cliente. */
  recipientAir: string;
  recipientSea: string;
};

const REQUIRED = ["line1", "city", "state", "zip"] as const;

/**
 * null si no está configurada o está mal formada. Sin dirección no se inventa
 * una: una dirección equivocada manda compras reales a otro lado.
 */
export function parseOriginAddress(raw: string | null | undefined): OriginAddress | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!REQUIRED.every((k) => typeof o[k] === "string" && (o[k] as string).trim())) return null;
  return {
    line1: (o.line1 as string).trim(),
    city: (o.city as string).trim(),
    state: (o.state as string).trim(),
    zip: (o.zip as string).trim(),
    ...(typeof o.phone === "string" && o.phone.trim() ? { phone: o.phone.trim() } : {}),
  };
}

/** "José Álvarez Ruiz" → "JoseAlvarezRuiz": sin tildes ni espacios, como se rotula. */
export function compactName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join("");
}

export function shippingAddressFor(origin: OriginAddress, customerName: string): ShippingAddress {
  const name = compactName(customerName);
  return {
    ...origin,
    country: "US",
    recipientAir: `AereoBMcargo ${name}`,
    recipientSea: `MaritimoBMcargo ${name}`,
  };
}
