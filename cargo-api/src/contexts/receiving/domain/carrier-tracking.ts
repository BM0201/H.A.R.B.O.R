/**
 * Rastreo del tramo en EE.UU. (tienda → bodega de Doral) a través de EasyPost.
 * Función PURA: traduce la respuesta del tracker de EasyPost a lo que muestra
 * Harbor. La llamada HTTP vive en infrastructure/easypost-tracker.ts.
 */
export type CarrierEvent = { at: string | null; message: string; place: string | null; status: string };

export type CarrierTracking = {
  status: string;
  statusLabel: string;
  carrier: string | null;
  estimatedDelivery: string | null;
  publicUrl: string | null;
  /** Más reciente primero. */
  events: CarrierEvent[];
};

const STATUS_LABEL: Record<string, string> = {
  unknown: "Sin datos del transportista todavía",
  pre_transit: "Etiqueta creada, aún no la entregan al transportista",
  in_transit: "En camino a Miami",
  transit: "En camino a Miami",
  out_for_delivery: "Sale hoy a entregarse en Miami",
  delivered: "Entregado en la bodega de Miami",
  available_for_pickup: "Disponible para retirar en el transportista",
  return_to_sender: "Lo están devolviendo a la tienda",
  failure: "Falló la entrega en Miami",
  cancelled: "Envío cancelado",
  error: "El transportista reportó un error",
};

export function easyPostStatusLabel(status: string | null | undefined): string {
  return STATUS_LABEL[(status ?? "unknown").toLowerCase()] ?? STATUS_LABEL.unknown;
}

/** Nombre del carrier como lo espera EasyPost; null = que lo detecte EasyPost. */
export function easyPostCarrier(carrier: string | null | undefined): string | null {
  switch ((carrier ?? "").toUpperCase()) {
    case "USPS":
      return "USPS";
    case "UPS":
      return "UPS";
    case "FEDEX":
      return "FedEx";
    default:
      return null;
  }
}

type RawDetail = {
  message?: string | null;
  status?: string | null;
  datetime?: string | null;
  tracking_location?: { city?: string | null; state?: string | null; country?: string | null } | null;
};
type RawTracker = {
  status?: string | null;
  carrier?: string | null;
  est_delivery_date?: string | null;
  public_url?: string | null;
  tracking_details?: RawDetail[] | null;
};

export function toCarrierTracking(raw: RawTracker): CarrierTracking {
  const events = (raw.tracking_details ?? [])
    .map((d) => {
      const loc = d.tracking_location;
      const place = [loc?.city, loc?.state, loc?.country].filter(Boolean).join(", ") || null;
      return { at: d.datetime ?? null, message: d.message?.trim() || easyPostStatusLabel(d.status), place, status: d.status ?? "unknown" };
    })
    .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  return {
    status: raw.status ?? "unknown",
    statusLabel: easyPostStatusLabel(raw.status),
    carrier: raw.carrier ?? null,
    estimatedDelivery: raw.est_delivery_date ?? null,
    publicUrl: raw.public_url ?? null,
    events,
  };
}
