/**
 * Teléfono del cliente → enlace de WhatsApp. Un número de 8 dígitos es
 * nicaragüense (se antepone 505); con código de país se respeta tal cual.
 */
const NI_COUNTRY = "505";

export function phoneDigits(phone: string | null | undefined): string {
  return (phone ?? "").replace(/\D+/g, "");
}

/** null si no alcanza para un número real — mejor sin botón que un chat a nadie. */
export function whatsappUrl(phone: string | null | undefined): string | null {
  const d = phoneDigits(phone);
  if (d.length === 8) return `https://wa.me/${NI_COUNTRY}${d}`;
  if (d.length >= 10 && d.length <= 15) return `https://wa.me/${d}`;
  return null;
}

/**
 * Los últimos 4 dígitos del teléfono: el código con que el cliente entra a su
 * casillero (decisión del dueño, 2026-12-12). No se los tiene que aprender ni
 * se le mandan. null si el casillero no tiene teléfono usable — ese no entra
 * hasta que se le registre uno.
 */
export function phoneLast4(phone: string | null | undefined): string | null {
  const d = phoneDigits(phone);
  return d.length >= 4 ? d.slice(-4) : null;
}
