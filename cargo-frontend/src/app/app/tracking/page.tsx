"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Radar, Search, ExternalLink, CheckCircle2, Circle } from "lucide-react";
import { apiFetch, unwrapApiData } from "@/lib/client/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EstadoPaquete, stageIcon } from "@/components/portal/estado-paquete";
import { WhatsAppButton } from "@/components/courier/contact";

/**
 * Rastrear un paquete con un solo dato: el código Harbor (6 letras) o el
 * tracking de la tienda (UPS, USPS, FedEx, Amazon…). Muestra en qué etapa va y
 * enlaza a la página oficial del carrier para el tramo dentro de EE.UU.
 */

type Step = { stage: string; label: string; state: "done" | "current" | "future"; at: string | null };
type Route = {
  trackingCode: string;
  status: string;
  stageLabel: string;
  mode: string;
  weightLb: number | null;
  amount: string | null;
  branchName: string | null;
  originCarrier: string | null;
  originTrackingNumber: string | null;
  carrierUrl: string | null;
  customer: {
    id: string;
    code: string;
    displayName: string;
    phone: string | null;
    whatsappUrl: string | null;
    deliveryMode: "PICKUP" | "HOME_DELIVERY";
  } | null;
  steps: Step[];
};

const CARRIER_LABEL: Record<string, string> = { USPS: "USPS", UPS: "UPS", FEDEX: "FedEx", AMAZON: "Amazon" };

type CarrierEvent = { at: string | null; message: string; place: string | null };
type CarrierLookup =
  | { configured: false }
  | { configured: true; ok: false; message: string }
  | {
      configured: true;
      ok: true;
      tracking: { statusLabel: string; carrier: string | null; estimatedDelivery: string | null; events: CarrierEvent[] };
    };

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("es-NI", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Managua" }) : "";

function Tracking() {
  const router = useRouter();
  const params = useSearchParams();
  const initial = params.get("q") ?? "";
  const [q, setQ] = useState(initial);
  const [route, setRoute] = useState<Route | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [carrier, setCarrier] = useState<CarrierLookup | null>(null);
  const [carrierLoading, setCarrierLoading] = useState(false);

  const lookup = useCallback(async (value: string) => {
    const query = value.trim();
    if (query.length < 4) return;
    setLoading(true);
    setError(null);
    const res = await apiFetch(`/api/tracking?q=${encodeURIComponent(query)}`);
    const json = await res.json().catch(() => null);
    setLoading(false);
    if (!res.ok) {
      setRoute(null);
      setError(res.status === 404 ? `No encontramos ningún paquete con “${query}”.` : json?.error?.message ?? "No se pudo rastrear");
      return;
    }
    const found = unwrapApiData(json) as Route;
    setRoute(found);
    setCarrier(null);
    if (!found.originTrackingNumber) return;
    setCarrierLoading(true);
    const cr = await apiFetch(`/api/tracking/carrier?q=${encodeURIComponent(query)}`);
    const cj = await cr.json().catch(() => null);
    setCarrierLoading(false);
    if (cr.ok) setCarrier(unwrapApiData(cj) as CarrierLookup);
  }, []);

  useEffect(() => {
    if (initial) void lookup(initial);
  }, [initial, lookup]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    router.replace(`/app/tracking?q=${encodeURIComponent(q.trim())}`);
    void lookup(q);
  };

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <form onSubmit={submit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--color-text-soft)]" aria-hidden />
          <input
            aria-label="Código del paquete"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
            placeholder="Ej.: K7PQ3M o 1Z999AA10123456784"
            autoCapitalize="characters"
            spellCheck={false}
            className="hm-input h-12 w-full pl-11 pr-3 font-mono text-base tracking-wide"
          />
        </div>
        <Button type="submit" size="lg" loading={loading} disabled={q.trim().length < 4}>
          Rastrear
        </Button>
      </form>

      {error && (
        <Card className="text-center">
          <p className="font-medium text-[var(--color-text)]">{error}</p>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">
            Revisá que esté completo. Si el cliente apenas compró, puede que todavía no haya llegado a Miami.
          </p>
        </Card>
      )}

      {!route && !error && (
        <Card className="flex flex-col items-center gap-2 py-10 text-center">
          <Radar className="h-8 w-8 text-[var(--color-text-soft)]" aria-hidden />
          <p className="max-w-sm text-sm text-[var(--color-text-muted)]">
            Escribí o escaneá el código. Vas a ver en qué etapa va, de quién es y el enlace al carrier.
          </p>
        </Card>
      )}

      {route && (
        <Card className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono text-2xl font-bold tabular-nums tracking-wide text-[var(--color-text)]">{route.trackingCode}</p>
              <p className="mt-0.5 text-sm text-[var(--color-text-muted)]">
                {route.mode === "SEA" ? "Marítimo" : "Aéreo"}
                {route.weightLb != null ? ` · ${route.weightLb} lb` : ""}
                {route.amount ? ` · ${route.amount}` : ""}
                {route.branchName ? ` · ${route.branchName}` : ""}
              </p>
            </div>
            <EstadoPaquete status={route.status} mode={route.mode} homeDelivery={route.customer?.deliveryMode === "HOME_DELIVERY"} />
          </div>

          {route.customer ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--color-surface-alt)] px-4 py-3">
              <span>
                <span className="block font-medium text-[var(--color-text)]">{route.customer.displayName}</span>
                <Link href={`/app/customers`} className="font-mono text-sm tabular-nums text-[var(--color-primary-700)] hover:underline">
                  {route.customer.code}
                </Link>
              </span>
              <WhatsAppButton url={route.customer.whatsappUrl} />
            </div>
          ) : (
            <p className="rounded-lg bg-[var(--color-warning-50)] px-4 py-3 text-sm text-[var(--color-warning-700)]">
              Paquete sin dueño todavía: se asigna desde “Paquetes sin dueño”.
            </p>
          )}

          <ol className="space-y-0">
            {route.steps.map((s, i) => {
              const Icon = s.state === "done" ? CheckCircle2 : s.state === "current" ? stageIcon(s.stage, route.mode) : Circle;
              const last = i === route.steps.length - 1;
              return (
                <li key={s.stage} className="relative flex gap-3 pb-4">
                  {!last && (
                    <span
                      aria-hidden
                      className={`absolute left-[11px] top-6 h-[calc(100%-1rem)] w-0.5 ${
                        s.state === "done" ? "bg-[var(--color-primary-500)]" : "bg-[var(--color-border-strong)]"
                      }`}
                    />
                  )}
                  <Icon
                    className={`relative h-6 w-6 shrink-0 ${
                      s.state === "future" ? "text-[var(--color-border-strong)]" : "text-[var(--color-primary-500)]"
                    }`}
                    aria-hidden
                  />
                  <span className="pt-0.5">
                    <span
                      className={`block text-sm ${
                        s.state === "current"
                          ? "font-semibold text-[var(--color-text)]"
                          : s.state === "done"
                            ? "text-[var(--color-text-secondary)]"
                            : "text-[var(--color-text-soft)]"
                      }`}
                    >
                      {s.label}
                      {s.state === "current" && <span className="sr-only"> (etapa actual)</span>}
                    </span>
                    {s.at && s.state !== "future" && <span className="block text-xs text-[var(--color-text-muted)]">{fmt(s.at)}</span>}
                  </span>
                </li>
              );
            })}
          </ol>

          {carrierLoading && <p className="text-sm text-[var(--color-text-muted)]">Consultando al transportista en EE.UU.…</p>}
          {carrier?.configured && carrier.ok && (
            <section className="space-y-2 rounded-lg border border-[var(--color-border)] p-4">
              <h3 className="text-sm font-semibold text-[var(--color-text)]">
                Tramo en EE.UU.{carrier.tracking.carrier ? ` · ${carrier.tracking.carrier}` : ""}
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)]">
                {carrier.tracking.statusLabel}
                {carrier.tracking.estimatedDelivery && ` · llega aprox. ${fmt(carrier.tracking.estimatedDelivery)}`}
              </p>
              {carrier.tracking.events.length > 0 && (
                <ul className="space-y-1.5 border-t border-[var(--color-border)] pt-2">
                  {carrier.tracking.events.slice(0, 6).map((e, i) => (
                    <li key={i} className="text-xs">
                      <span className="block text-[var(--color-text)]">{e.message}</span>
                      <span className="text-[var(--color-text-muted)]">
                        {[fmt(e.at), e.place].filter(Boolean).join(" · ")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {carrier?.configured && !carrier.ok && (
            <p className="text-sm text-[var(--color-text-muted)]">{carrier.message}</p>
          )}

          {route.originTrackingNumber && route.carrierUrl && (
            <a
              href={route.carrierUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 rounded-lg border border-[var(--color-border-strong)] px-4 py-3 hover:border-[var(--color-primary-500)]"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium text-[var(--color-text)]">
                  Ver el tramo en EE.UU. en {CARRIER_LABEL[route.originCarrier ?? ""] ?? "17TRACK"}
                </span>
                <span className="block truncate font-mono text-xs text-[var(--color-text-muted)]">{route.originTrackingNumber}</span>
              </span>
              <ExternalLink className="h-4 w-4 shrink-0 text-[var(--color-primary-700)]" aria-hidden />
            </a>
          )}
        </Card>
      )}
    </section>
  );
}

export default function TrackingPage() {
  return (
    <Suspense fallback={null}>
      <Tracking />
    </Suspense>
  );
}
