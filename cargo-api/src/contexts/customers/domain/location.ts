/**
 * Ubicación de entrega a partir de lo que el cliente manda por WhatsApp:
 * "12.1364, -86.2514" o un enlace de Google Maps (…?q=lat,lng, …/@lat,lng,17z,
 * …!3dlat!4dlng). Los enlaces cortos (maps.app.goo.gl) no traen coordenadas sin
 * abrirlos: se rechazan con un mensaje que dice qué pegar en su lugar.
 */
export type LatLng = { lat: number; lng: number };

export type ParsedLocation = { ok: true; value: LatLng } | { ok: false; reason: "SHORT_LINK" | "UNREADABLE" | "OUT_OF_RANGE" };

const NUM = "(-?\\d{1,3}(?:\\.\\d+)?)";
const PATTERNS = [
  new RegExp(`!3d${NUM}!4d${NUM}`), // el pin exacto de un lugar (va antes que @, que es el centro del mapa)
  new RegExp(`[?&](?:q|query|ll|destination)=${NUM}(?:,|%2C)\\s*${NUM}`, "i"),
  new RegExp(`@${NUM},${NUM}`),
  new RegExp(`^\\s*${NUM}\\s*,\\s*${NUM}\\s*$`),
];

export function parseLocation(input: string | null | undefined): ParsedLocation {
  const text = (input ?? "").trim();
  if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(text)) return { ok: false, reason: "SHORT_LINK" };
  for (const re of PATTERNS) {
    const m = text.match(re);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return { ok: false, reason: "OUT_OF_RANGE" };
    }
    return { ok: true, value: { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 } };
  }
  return { ok: false, reason: "UNREADABLE" };
}

export const LOCATION_ERROR: Record<Exclude<ParsedLocation, { ok: true }>["reason"], string> = {
  SHORT_LINK: "Ese es un enlace corto: abrilo y copiá el enlace largo del navegador, o pegá las coordenadas (12.13, -86.25).",
  UNREADABLE: "No se encontraron coordenadas. Pegá el enlace de Google Maps o las coordenadas (12.13, -86.25).",
  OUT_OF_RANGE: "Esas coordenadas no son válidas.",
};
