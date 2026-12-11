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
