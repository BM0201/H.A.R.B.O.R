"use client";

import { useCallback, useEffect, useState } from "react";
import { MapPin, PackageCheck, RefreshCw, Truck, Navigation, LocateFixed, Route as RouteIcon } from "lucide-react";
import toast from "react-hot-toast";
import { apiFetch, unwrapApiData } from "@/lib/client/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CallButton, WhatsAppButton } from "@/components/courier/contact";

/**
 * Reparto a domicilio. Los paquetes que llegaron a Nicaragua de clientes que
 * pidieron entrega en casa aparecen acá, agrupados en paradas (una por cliente).
 * Pensado para el teléfono del repartidor: botones grandes, una acción por paquete.
 * El orden es la ruta sugerida (cercanía desde su ubicación); los mapas y el chat
 * abren en una pestaña nueva para que Harbor no se cierre.
 */

type StopPackage = { id: string; trackingCode: string; mode: string; weightLb: number | null; amount: number | null };
type Stop = {
  customerId: string;
  code: string;
  name: string;
  phone: string | null;
  whatsappUrl: string | null;
  address: string | null;
  location: { lat: number; lng: number } | null;
  legKm: number | null;
  packages: StopPackage[];
};
type Queue = { stops: Stop[]; totalKm: number; withoutPin: number; upcomingCount: number };
type Here = { lat: number; lng: number };

const pt = (p: Here) => `${p.lat},${p.lng}`;

/** Suma del flete de la parada; null si ningún paquete tiene monto. */
function stopTotal(s: Stop): number | null {
  const conMonto = s.packages.filter((p) => p.amount != null);
  return conMonto.length ? conMonto.reduce((a, p) => a + (p.amount ?? 0), 0) : null;
}

/** Con pin: navegación directa al punto. Sin pin: búsqueda por la dirección escrita. */
const stopMapUrl = (s: Stop) =>
  s.location
    ? `https://www.google.com/maps/dir/?api=1&destination=${pt(s.location)}&travelmode=driving`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.address ?? ""}, Nicaragua`)}`;

// Google Maps acepta hasta 9 paradas intermedias por enlace; el resto se abre parada por parada.
const MAX_WAYPOINTS = 9;
function fullRouteUrl(stops: Stop[], here: Here | null) {
  const pinned = stops.filter((s) => s.location).slice(0, MAX_WAYPOINTS + 1);
  if (pinned.length === 0) return null;
  const dest = pinned[pinned.length - 1].location!;
  const waypoints = pinned.slice(0, -1).map((s) => pt(s.location!)).join("|");
  return (
    `https://www.google.com/maps/dir/?api=1&destination=${pt(dest)}&travelmode=driving` +
    (here ? `&origin=${pt(here)}` : "") +
    (waypoints ? `&waypoints=${encodeURIComponent(waypoints)}` : "")
  );
}

async function deliverPackage(id: string): Promise<string | null> {
  const res = await apiFetch(`/api/delivery/${id}/deliver`, { method: "POST", body: "{}" });
  if (res.ok) return null;
  const json = await res.json().catch(() => null);
  return json?.error?.message ?? "No se pudo marcar como entregado";
}

function PackageLine({ p, onDelivered }: { p: StopPackage; onDelivered: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const deliver = async () => {
    setBusy(true);
    const error = await deliverPackage(p.id);
    setBusy(false);
    if (error) {
      toast.error(error);
      setConfirming(false);
      return;
    }
    toast.success(`${p.trackingCode} entregado`);
    onDelivered();
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span>
        <span className="block font-mono text-base font-semibold tabular-nums text-[var(--color-text)]">{p.trackingCode}</span>
        <span className="block text-xs text-[var(--color-text-muted)]">
          {p.mode === "SEA" ? "Marítimo" : "Aéreo"}
          {p.weightLb != null ? ` · ${p.weightLb} lb` : ""}
          {p.amount != null ? ` · flete $${p.amount.toFixed(2)}` : ""}
        </span>
      </span>
      {confirming ? (
        <span className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={busy}>
            No
          </Button>
          <Button variant="success" size="sm" loading={busy} onClick={deliver}>
            Sí, lo entregué
          </Button>
        </span>
      ) : (
        <Button variant="secondary" size="sm" icon={<PackageCheck className="h-4 w-4" />} onClick={() => setConfirming(true)}>
          Entregado
        </Button>
      )}
    </li>
  );
}

/** Toda la parada de una: el cliente recibe sus paquetes juntos. */
function StopDeliverAll({ stop, onDone }: { stop: Stop; onDone: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const n = stop.packages.length;

  const deliverAll = async () => {
    setBusy(true);
    const errors: string[] = [];
    for (const p of stop.packages) {
      const error = await deliverPackage(p.id);
      if (error) errors.push(`${p.trackingCode}: ${error}`);
    }
    setBusy(false);
    setConfirming(false);
    if (errors.length) toast.error(errors[0]);
    else toast.success(`${n} paquetes entregados a ${stop.name.split(" ")[0]}`);
    onDone();
  };

  if (confirming) {
    return (
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={busy}>
          No
        </Button>
        <Button variant="success" loading={busy} onClick={() => void deliverAll()}>
          Sí, entregué los {n}
        </Button>
      </div>
    );
  }
  return (
    <Button
      className="w-full"
      icon={<PackageCheck className="h-4 w-4" />}
      onClick={() => setConfirming(true)}
    >
      Entregar los {n}
    </Button>
  );
}

export default function DeliveryPage() {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [loading, setLoading] = useState(true);
  const [here, setHere] = useState<Here | null>(null);
  const [locating, setLocating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await apiFetch(`/api/delivery${here ? `?lat=${here.lat}&lng=${here.lng}` : ""}`);
    const json = await res.json().catch(() => null);
    if (res.ok) setQueue(unwrapApiData(json) as Queue);
    else toast.error(json?.error?.message ?? "No se pudo cargar el reparto");
    setLoading(false);
  }, [here]);

  const locate = () => {
    if (!("geolocation" in navigator)) return void toast.error("Este teléfono no comparte ubicación");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setHere({ lat: Math.round(pos.coords.latitude * 1e5) / 1e5, lng: Math.round(pos.coords.longitude * 1e5) / 1e5 });
      },
      () => {
        setLocating(false);
        toast.error("No se pudo leer tu ubicación. Activá el GPS y dale permiso al navegador.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  useEffect(() => {
    void load();
  }, [load]);

  const stops = queue?.stops ?? [];
  const pkgCount = stops.reduce((n, s) => n + s.packages.length, 0);
  const routeUrl = fullRouteUrl(stops, here);

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-medium text-[var(--color-text)]">
            {loading && !queue
              ? "Cargando paradas…"
              : `${stops.length} parada${stops.length === 1 ? "" : "s"} · ${pkgCount} paquete${pkgCount === 1 ? "" : "s"} para entregar`}
          </p>
          {queue && queue.upcomingCount > 0 && (
            <p className="text-sm text-[var(--color-text-muted)]">
              {queue.upcomingCount === 1 ? "1 más viene en camino" : `${queue.upcomingCount} más vienen en camino`}
            </p>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0"
          icon={<RefreshCw className="h-4 w-4" />}
          onClick={load}
          loading={loading}
        >
          <span className="hidden sm:inline">Actualizar</span>
        </Button>
      </header>

      {stops.length > 0 && (
        <Card className="space-y-3">
          <div className="flex items-start gap-3">
            <RouteIcon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-primary-700)]" aria-hidden />
            <div className="flex-1 text-sm">
              <p className="font-semibold text-[var(--color-text)]">
                Ruta sugerida{queue && queue.totalKm > 0 ? ` · ~${queue.totalKm} km en línea recta` : ""}
              </p>
              <p className="text-[var(--color-text-muted)]">
                {here ? "Ordenada desde donde estás ahora." : "Ordenada por cercanía entre paradas. Usá tu ubicación para empezar por la más cercana."}
                {queue && queue.withoutPin > 0 &&
                  ` ${queue.withoutPin} parada${queue.withoutPin === 1 ? "" : "s"} sin ubicación en el mapa van al final.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {!here && (
              <Button variant="secondary" size="sm" loading={locating} icon={<LocateFixed className="h-4 w-4" />} onClick={locate}>
                Usar mi ubicación
              </Button>
            )}
            {routeUrl && (
              <a
                href={routeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-primary-500)] px-3 text-sm font-semibold text-white hover:bg-[var(--color-primary-700)]"
              >
                <Navigation className="h-4 w-4" aria-hidden />
                Abrir ruta completa en Google Maps
              </a>
            )}
          </div>
        </Card>
      )}

      {!loading && stops.length === 0 && (
        <Card className="flex flex-col items-center gap-2 py-10 text-center">
          <Truck className="h-8 w-8 text-[var(--color-text-soft)]" aria-hidden />
          <p className="font-medium text-[var(--color-text)]">No hay paquetes para repartir.</p>
          <p className="max-w-sm text-sm text-[var(--color-text-muted)]">
            Cuando llegue a Nicaragua un paquete de un cliente que pidió entrega a domicilio, aparece acá con su dirección.
          </p>
        </Card>
      )}

      <ol className="space-y-4">
        {stops.map((s, i) => (
          <li key={s.customerId}>
            <Card className="space-y-3">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-text)] text-sm font-bold tabular-nums text-[var(--color-surface)]">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-semibold leading-tight text-[var(--color-text)]">{s.name}</p>
                  <p className="font-mono text-sm tabular-nums text-[var(--color-text-muted)]">{s.code}</p>
                </div>
                {s.legKm != null && (
                  <span className="shrink-0 text-sm tabular-nums text-[var(--color-text-muted)]">{s.legKm} km</span>
                )}
              </div>

              {s.address || s.location ? (
                <a
                  href={stopMapUrl(s)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-2 rounded-lg bg-[var(--color-surface-alt)] p-3 text-[0.9375rem] leading-snug text-[var(--color-text)] hover:bg-[var(--color-border)]"
                >
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-primary-700)]" aria-hidden />
                  <span className="flex-1">
                    {s.address ?? "Ubicación en el mapa"}
                    {!s.location && <span className="block text-xs text-[var(--color-text-muted)]">Sin pin en el mapa: se busca por la dirección escrita.</span>}
                  </span>
                  <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-text-soft)]" aria-label="Abrir en el mapa" />
                </a>
              ) : (
                <p className="text-sm text-[var(--color-warning-700)]">Sin dirección: llamale antes de salir.</p>
              )}

              <div className="flex flex-wrap gap-2">
                <WhatsAppButton
                  url={s.whatsappUrl}
                  label="Avisar que voy"
                  text={`Hola ${s.name.split(" ")[0]}, soy el repartidor de BM Cargo. Voy en camino con tu${s.packages.length > 1 ? "s" : ""} paquete${s.packages.length > 1 ? "s" : ""}.`}
                />
                <CallButton phone={s.phone} />
              </div>

              <ul className="divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
                {s.packages.map((p) => (
                  <PackageLine key={p.id} p={p} onDelivered={load} />
                ))}
              </ul>

              {/* El flete de la parada entera: lo que el cliente tiene que pagar por
                  todo lo que recibe hoy. Si ya pagó en caja, no se le vuelve a cobrar. */}
              {stopTotal(s) != null && (
                <p className="flex items-center justify-between border-t border-[var(--color-border)] pt-3 text-sm">
                  <span className="text-[var(--color-text-muted)]">Flete de esta parada</span>
                  <span className="text-base font-bold tabular-nums text-[var(--color-text)]">
                    ${stopTotal(s)!.toFixed(2)}
                  </span>
                </p>
              )}

              {s.packages.length > 1 && <StopDeliverAll stop={s} onDone={load} />}
            </Card>
          </li>
        ))}
      </ol>
    </section>
  );
}
