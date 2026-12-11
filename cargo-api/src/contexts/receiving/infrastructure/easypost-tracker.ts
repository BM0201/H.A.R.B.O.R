/**
 * Adaptador HTTP de EasyPost (POST /v2/trackers, Basic auth con la API key como
 * usuario). La key vive SOLO en el servidor: `EASYPOST_API_KEY` (usar primero la
 * de pruebas, que empieza con EZTK). Sin key → `null`: Harbor sigue con los
 * enlaces a la web del carrier.
 *
 * shortcut: caché en memoria por proceso (15 min) para no gastar cuota en cada
 * vista; en varios servidores cada uno tiene la suya — pasar a Redis/DB si la
 * cuota de EasyPost se vuelve un problema.
 */
import { toCarrierTracking, easyPostCarrier, type CarrierTracking } from "@/contexts/receiving/domain/carrier-tracking";

const ENDPOINT = "https://api.easypost.com/v2/trackers";
const TTL_MS = 15 * 60 * 1000;
const cache = new Map<string, { at: number; value: CarrierTracking }>();

export type CarrierLookup =
  | { configured: false }
  | { configured: true; ok: true; tracking: CarrierTracking }
  | { configured: true; ok: false; message: string };

export async function lookupCarrierTracking(
  trackingCode: string,
  carrier: string | null,
  deps: { apiKey?: string; fetchImpl?: typeof fetch; now?: () => number } = {},
): Promise<CarrierLookup> {
  const apiKey = deps.apiKey ?? process.env.EASYPOST_API_KEY;
  if (!apiKey) return { configured: false };
  const now = deps.now ?? Date.now;

  const key = trackingCode.trim().toUpperCase();
  const hit = cache.get(key);
  if (hit && now() - hit.at < TTL_MS) return { configured: true, ok: true, tracking: hit.value };

  const form = new URLSearchParams();
  form.append("tracker[tracking_code]", trackingCode.trim());
  const epCarrier = easyPostCarrier(carrier);
  if (epCarrier) form.append("tracker[carrier]", epCarrier);

  try {
    const res = await (deps.fetchImpl ?? fetch)(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form,
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !data) {
      const msg = (data?.error as { message?: string } | undefined)?.message;
      return { configured: true, ok: false, message: msg ?? `EasyPost respondió ${res.status}` };
    }
    const tracking = toCarrierTracking(data);
    cache.set(key, { at: now(), value: tracking });
    return { configured: true, ok: true, tracking };
  } catch {
    // Caída o lentitud de EasyPost: no rompe el rastreo de Harbor, solo falta este tramo.
    return { configured: true, ok: false, message: "No se pudo consultar al transportista ahora." };
  }
}

/** Solo para tests. */
export function clearCarrierTrackingCache() {
  cache.clear();
}
