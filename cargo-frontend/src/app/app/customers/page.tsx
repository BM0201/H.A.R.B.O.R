"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  Plus,
  Search,
  Store,
  Truck,
  ExternalLink,
  MapPin,
  Pencil,
  X,
  PackageOpen,
} from "lucide-react";
import toast from "react-hot-toast";
import { apiFetch, unwrapApiData } from "@/lib/client/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EstadoPaquete } from "@/components/portal/estado-paquete";
import {
  CallButton,
  CopyButton,
  WhatsAppButton,
  addressMessage,
  compactName,
  type OriginAddress,
} from "@/components/courier/contact";

/**
 * Casilleros: quién es cada cliente (número NIC, nombre, teléfono), cuántos
 * paquetes tiene y cuántos vienen en camino, y cómo recibe — retira en bodega o
 * a domicilio. La dirección de Miami es la misma para todos; lo que cambia es el
 * nombre en la etiqueta ("AereoBMcargo BayardoMendoza").
 */

type DeliveryMode = "PICKUP" | "HOME_DELIVERY";
type Counts = { total: number; waiting: number; ready: number };

type Row = {
  id: string;
  code: string;
  displayName: string;
  phone: string | null;
  isActive: boolean;
  deliveryMode: DeliveryMode;
  whatsappUrl: string | null;
  packages: Counts;
};

type Pkg = {
  id: string;
  trackingCode: string;
  status: string;
  mode: string;
  originCarrier: string | null;
  originTrackingNumber: string | null;
  weightOriginLb: number | null;
  quoteSubtotal: number | null;
  carrierUrl: string | null;
};

type Detail = {
  id: string;
  code: string;
  displayName: string;
  phone: string | null;
  email: string | null;
  taxId: string | null;
  isActive: boolean;
  deliveryMode: DeliveryMode;
  deliveryAddress: string | null;
  deliveryLat: number | null;
  deliveryLng: number | null;
  whatsappUrl: string | null;
  counts: Counts;
  packages: Pkg[];
};

type Filter = "all" | "waiting" | "ready" | "home";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "waiting", label: "En camino" },
  { key: "ready", label: "Listos" },
  { key: "home", label: "A domicilio" },
];

const matches = (r: Row, f: Filter) =>
  f === "all" ||
  (f === "waiting" && r.packages.waiting > 0) ||
  (f === "ready" && r.packages.ready > 0) ||
  (f === "home" && r.deliveryMode === "HOME_DELIVERY");

const CARRIER_LABEL: Record<string, string> = {
  USPS: "USPS",
  UPS: "UPS",
  FEDEX: "FedEx",
  AMAZON: "Amazon",
};

async function call<T>(
  url: string,
  init?: { method: string; body: unknown },
): Promise<T | null> {
  const res = await apiFetch(
    url,
    init ? { method: init.method, body: JSON.stringify(init.body) } : undefined,
  );
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const fieldErrors = json?.error?.details?.fieldErrors as
      Record<string, string[]> | undefined;
    const first = fieldErrors ? Object.values(fieldErrors).flat()[0] : null;
    toast.error(
      first ?? json?.error?.message ?? "No se pudo completar la operación",
    );
    return null;
  }
  return unwrapApiData(json) as T;
}

/* ─────────────────────────── Piezas ─────────────────────────── */

function DeliveryTag({ mode }: { mode: DeliveryMode }) {
  const home = mode === "HOME_DELIVERY";
  const Icon = home ? Truck : Store;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-secondary)]">
      <Icon className="h-4 w-4 text-[var(--color-text-soft)]" aria-hidden />
      {home ? "A domicilio" : "Retira en bodega"}
    </span>
  );
}

function CountCell({
  n,
  label,
  strong,
}: {
  n: number;
  label: string;
  strong?: boolean;
}) {
  if (n === 0) return null;
  return (
    <span className="flex flex-col items-end leading-tight">
      <span
        className={`tabular-nums text-base font-semibold ${
          n === 0
            ? "text-[var(--color-text-soft)]"
            : strong
              ? "text-[var(--color-success-700)]"
              : "text-[var(--color-text)]"
        }`}
      >
        {n}
      </span>
      <span className="text-[0.6875rem] text-[var(--color-text-soft)]">
        {label}
      </span>
    </span>
  );
}

function DeliveryChoice({
  value,
  onChange,
  address,
  onAddress,
  location,
  onLocation,
}: {
  value: DeliveryMode;
  onChange: (v: DeliveryMode) => void;
  address: string;
  onAddress: (v: string) => void;
  location: string;
  onLocation: (v: string) => void;
}) {
  const opt = (
    v: DeliveryMode,
    label: string,
    hint: string,
    Icon: typeof Store,
  ) => (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${
        value === v
          ? "border-[var(--color-primary-500)] bg-[var(--color-primary-50)]"
          : "border-[var(--color-border-strong)] hover:border-[var(--color-text-soft)]"
      }`}
    >
      <input
        type="radio"
        name="deliveryMode"
        value={v}
        checked={value === v}
        onChange={() => onChange(v)}
        className="mt-1 accent-[var(--color-primary-500)]"
      />
      <span>
        <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text)]">
          <Icon className="h-4 w-4" aria-hidden />
          {label}
        </span>
        <span className="block text-xs text-[var(--color-text-muted)]">
          {hint}
        </span>
      </span>
    </label>
  );
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium text-[var(--color-text-secondary)]">
        ¿Cómo recibe sus paquetes?
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {opt(
          "PICKUP",
          "Retira en bodega",
          "Viene al mostrador cuando le avisamos",
          Store,
        )}
        {opt(
          "HOME_DELIVERY",
          "Se lo llevamos",
          "El repartidor lo entrega en su casa",
          Truck,
        )}
      </div>
      {value === "HOME_DELIVERY" && (
        <div className="space-y-1">
          <label
            htmlFor="delivery-address"
            className="block text-sm font-medium text-[var(--color-text-secondary)]"
          >
            Dirección de entrega
          </label>
          <textarea
            id="delivery-address"
            value={address}
            onChange={(e) => onAddress(e.target.value)}
            required
            rows={2}
            placeholder="Ej.: Bello Horizonte, de la rotonda 2c al lago, casa B-12"
            className="hm-input w-full resize-y py-2"
          />
          <Input
            id="delivery-location"
            label="Ubicación en el mapa (opcional)"
            value={location}
            onChange={(e) => onLocation(e.target.value)}
            placeholder="Pegá el enlace de Google Maps o 12.13, -86.25"
            hint="La que el cliente manda por WhatsApp. Con ella el repartidor arma la ruta."
          />
        </div>
      )}
    </fieldset>
  );
}

/** La dirección de Miami: igual para todos. Con cliente, muestra su nombre de etiqueta. */
function ShippingAddress({
  origin,
  name,
}: {
  origin: OriginAddress | null;
  name?: string;
}) {
  if (!origin) {
    return (
      <p className="text-sm text-[var(--color-warning-700)]">
        Falta cargar la dirección de la bodega de Miami. Se configura una sola
        vez en Ajustes del sistema (clave{" "}
        <code className="font-mono">harbor.origin_address</code>).
      </p>
    );
  }
  const n = name ? compactName(name) : "NombreApellido";
  const line = (label: string, value: string, copy = true) => (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="min-w-0">
        <span className="block text-[0.6875rem] font-medium text-[var(--color-text-soft)]">
          {label}
        </span>
        <span className="block truncate font-mono text-sm text-[var(--color-text)]">
          {value}
        </span>
      </span>
      {copy && <CopyButton value={value} />}
    </div>
  );
  return (
    <div className="divide-y divide-[var(--color-border)]">
      {line("Nombre · envío aéreo", `AereoBMcargo ${n}`, !!name)}
      {line("Nombre · envío marítimo", `MaritimoBMcargo ${n}`, !!name)}
      {line("Dirección", origin.line1)}
      {line(
        "Ciudad, estado y ZIP",
        `${origin.city}, ${origin.state} ${origin.zip}`,
      )}
      {origin.phone && line("Teléfono", origin.phone)}
    </div>
  );
}

/* ─────────────────────────── Alta ─────────────────────────── */

function CreatePanel({
  onCreated,
  onCancel,
}: {
  onCreated: (d: Detail) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [mode, setMode] = useState<DeliveryMode>("PICKUP");
  const [address, setAddress] = useState("");
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const created = await call<Detail>("/api/customers", {
      method: "POST",
      body: {
        name,
        phone,
        deliveryMode: mode,
        deliveryAddress: mode === "HOME_DELIVERY" ? address : null,
        deliveryLocation: mode === "HOME_DELIVERY" ? location : null,
      },
    });
    setSaving(false);
    if (created) {
      toast.success(`Casillero ${created.code} creado`);
      onCreated(created);
    }
  };

  return (
    <Card>
      <form onSubmit={submit} className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-text)]">
              Nuevo casillero
            </h2>
            <p className="text-sm text-[var(--color-text-muted)]">
              El número NIC se asigna solo al guardar.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            id="new-name"
            label="Nombre del cliente"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={3}
            autoFocus
            placeholder="Nombre y apellido"
          />
          <Input
            id="new-phone"
            label="Teléfono (WhatsApp)"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            placeholder="8888 1234"
            hint="8 dígitos; se asume Nicaragua (+505)"
          />
        </div>
        <DeliveryChoice
          value={mode}
          onChange={setMode}
          address={address}
          onAddress={setAddress}
          location={location}
          onLocation={setLocation}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" loading={saving}>
            Crear casillero
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* ─────────────────────────── Ficha ─────────────────────────── */

/** Entrada manual de carga: no hay conexión con la bodega de Miami, cada paquete se teclea acá. */
function AddPackageForm({
  customerId,
  onAdded,
}: {
  customerId: string;
  onAdded: (d: Detail) => void;
}) {
  const [mode, setMode] = useState<"AIR" | "SEA">("AIR");
  const [weight, setWeight] = useState("");
  const [tracking, setTracking] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const next = await call<Detail>(`/api/customers/${customerId}/packages`, {
      method: "POST",
      body: {
        mode,
        weightOriginLb: weight ? Number(weight) : null,
        carrierTracking: tracking.trim() || null,
      },
    });
    setSaving(false);
    if (next) {
      toast.success("Paquete registrado");
      setWeight("");
      setTracking("");
      onAdded(next);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-lg border border-[var(--color-border)] p-3"
    >
      <fieldset className="flex gap-4 text-sm text-[var(--color-text)]">
        <legend className="sr-only">Modalidad</legend>
        {(
          [
            ["AIR", "Aéreo"],
            ["SEA", "Marítimo"],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className="flex items-center gap-1.5">
            <input
              type="radio"
              name="pkg-mode"
              checked={mode === value}
              onChange={() => setMode(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          id="pkg-weight"
          label="Peso (lb)"
          type="number"
          inputMode="decimal"
          min="0.01"
          max="5000"
          step="0.01"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
        />
        <Input
          id="pkg-tracking"
          label="Tracking del carrier (opcional)"
          value={tracking}
          onChange={(e) => setTracking(e.target.value)}
          maxLength={200}
        />
      </div>
      <Button type="submit" loading={saving}>
        Registrar paquete
      </Button>
    </form>
  );
}

function DetailPanel({
  detail,
  origin,
  onChange,
  onClose,
}: {
  detail: Detail;
  origin: OriginAddress | null;
  onChange: (d: Detail) => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(detail.displayName);
  const [phone, setPhone] = useState(detail.phone ?? "");
  const [mode, setMode] = useState<DeliveryMode>(detail.deliveryMode);
  const [address, setAddress] = useState(detail.deliveryAddress ?? "");
  const pin = detail.deliveryLat != null && detail.deliveryLng != null ? `${detail.deliveryLat}, ${detail.deliveryLng}` : "";
  const [location, setLocation] = useState(pin);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEditing(false);
    setName(detail.displayName);
    setPhone(detail.phone ?? "");
    setMode(detail.deliveryMode);
    setAddress(detail.deliveryAddress ?? "");
    setLocation(pin);
  }, [detail, pin]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const next = await call<Detail>(`/api/customers/${detail.id}`, {
      method: "PATCH",
      body: {
        name,
        phone,
        deliveryMode: mode,
        deliveryAddress: mode === "HOME_DELIVERY" ? address : null,
        deliveryLocation: mode === "HOME_DELIVERY" ? location : null,
      },
    });
    setSaving(false);
    if (next) {
      toast.success("Cambios guardados");
      onChange(next);
    }
  };

  const toggleActive = async () => {
    const next = await call<Detail>(`/api/customers/${detail.id}`, {
      method: "PATCH",
      body: { isActive: !detail.isActive },
    });
    if (next) onChange(next);
  };

  return (
    <Card className="space-y-6">
      {/* Identidad + contacto */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-2xl font-bold tabular-nums tracking-wide text-[var(--color-text)]">
                {detail.code}
              </span>
              <CopyButton value={detail.code} />
            </div>
            <p className="truncate text-lg font-semibold text-[var(--color-text)]">
              {detail.displayName}
            </p>
            <p className="text-sm text-[var(--color-text-muted)]">
              {detail.phone ?? "Sin teléfono"}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Cerrar ficha"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        {!detail.isActive && (
          <p className="rounded-lg bg-[var(--color-surface-alt)] px-3 py-2 text-sm text-[var(--color-text-secondary)]">
            Casillero desactivado: no aparece en búsquedas del mostrador ni
            recibe paquetes nuevos.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <WhatsAppButton url={detail.whatsappUrl} />
          {origin && (
            <WhatsAppButton
              url={detail.whatsappUrl}
              label="Enviarle su dirección"
              text={addressMessage(origin, detail.displayName, detail.code)}
            />
          )}
          <CallButton phone={detail.phone} />
        </div>
      </div>

      {/* Conteos */}
      <dl className="grid grid-cols-3 divide-x divide-[var(--color-border)] rounded-lg border border-[var(--color-border)]">
        {[
          ["En camino", detail.counts.waiting],
          ["Listos", detail.counts.ready],
          ["Total", detail.counts.total],
        ].map(([label, n]) => (
          <div key={label} className="px-3 py-2.5 text-center">
            <dt className="text-xs text-[var(--color-text-muted)]">{label}</dt>
            <dd className="tabular-nums text-xl font-bold text-[var(--color-text)]">
              {n}
            </dd>
          </div>
        ))}
      </dl>

      {/* Cómo recibe / editar */}
      {editing ? (
        <form
          onSubmit={save}
          className="space-y-4 rounded-lg border border-[var(--color-border)] p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              id="edit-name"
              label="Nombre del cliente"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={3}
            />
            <Input
              id="edit-phone"
              label="Teléfono (WhatsApp)"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </div>
          <DeliveryChoice
            value={mode}
            onChange={setMode}
            address={address}
            onAddress={setAddress}
            location={location}
            onLocation={setLocation}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={toggleActive}
            >
              {detail.isActive ? "Desactivar casillero" : "Reactivar casillero"}
            </Button>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEditing(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" loading={saving}>
                Guardar
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <DeliveryTag mode={detail.deliveryMode} />
            {detail.deliveryMode === "HOME_DELIVERY" && detail.deliveryAddress && (
              <p className="flex items-start gap-1.5 text-sm text-[var(--color-text-muted)]">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                {detail.deliveryAddress}
              </p>
            )}
            {detail.deliveryMode === "HOME_DELIVERY" &&
              (pin ? (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${detail.deliveryLat},${detail.deliveryLng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-medium text-[var(--color-primary-700)] hover:underline"
                >
                  Ver su ubicación en el mapa
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-sm text-[var(--color-warning-700)]">Sin ubicación en el mapa: su parada va al final de la ruta.</p>
                  <WhatsAppButton
                    url={detail.whatsappUrl}
                    label="Pedirle su ubicación"
                    text={`Hola ${detail.displayName.split(" ")[0]}, para llevarte tus paquetes de BM Cargo, ¿nos mandás tu ubicación por aquí? (clip → Ubicación)`}
                  />
                </div>
              ))}
          </div>
          <Button
            variant="secondary"
            size="sm"
            icon={<Pencil className="h-4 w-4" />}
            onClick={() => setEditing(true)}
          >
            Editar
          </Button>
        </div>
      )}

      {/* Dirección de compra */}
      <section className="space-y-1">
        <h3 className="text-sm font-semibold text-[var(--color-text)]">
          Su dirección para comprar en EE.UU.
        </h3>
        <ShippingAddress origin={origin} name={detail.displayName} />
      </section>

      {/* Paquetes */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-[var(--color-text)]">
          Paquetes
        </h3>
        {detail.isActive && <AddPackageForm customerId={detail.id} onAdded={onChange} />}
        {detail.packages.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">
            Todavía no tiene paquetes. Registrá arriba cada paquete que llegue
            a su nombre.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-border)]">
            {detail.packages.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <span className="min-w-0">
                  <span className="block font-mono text-sm font-semibold tabular-nums text-[var(--color-text)]">
                    {p.trackingCode}
                  </span>
                  <span className="block text-xs text-[var(--color-text-muted)]">
                    {p.mode === "SEA" ? "Marítimo" : "Aéreo"}
                    {p.weightOriginLb != null
                      ? ` · ${p.weightOriginLb} lb`
                      : ""}
                    {p.quoteSubtotal != null
                      ? ` · $${p.quoteSubtotal.toFixed(2)}`
                      : ""}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <EstadoPaquete status={p.status} mode={p.mode} size="sm" homeDelivery={detail.deliveryMode === "HOME_DELIVERY"} />
                  {p.carrierUrl && (
                    <a
                      href={p.carrierUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary-700)] hover:underline"
                    >
                      {CARRIER_LABEL[p.originCarrier ?? ""] ?? "Rastrear"}
                      <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Card>
  );
}

/* ─────────────────────────── Página ─────────────────────────── */

export default function CustomersPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [origin, setOrigin] = useState<OriginAddress | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (query: string) => {
    const data = await call<{ origin: OriginAddress | null; items: Row[] }>(
      `/api/customers?includeInactive=true${query ? `&q=${encodeURIComponent(query)}` : ""}`,
    );
    if (data) {
      setRows(data.items);
      setOrigin(data.origin);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(q), 250);
    return () => clearTimeout(t);
  }, [q, load]);

  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map((f) => [
          f.key,
          rows.filter((r) => matches(r, f.key)).length,
        ]),
      ) as Record<Filter, number>,
    [rows],
  );
  const visible = rows.filter((r) => matches(r, filter));

  const reveal = () =>
    setTimeout(
      () =>
        panelRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        }),
      0,
    );

  const open = async (id: string) => {
    setCreating(false);
    const d = await call<Detail>(`/api/customers/${id}`);
    if (d) {
      setDetail(d);
      reveal();
    }
  };

  const changed = (d: Detail) => {
    setDetail(d);
    setCreating(false);
    void load(q);
  };

  return (
    <section className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* Lista */}
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--color-text-soft)]"
                aria-hidden
              />
              <input
                aria-label="Buscar casillero"
                placeholder="Nombre, teléfono o NIC"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                autoFocus
                className="hm-input h-12 w-full pl-11 pr-3 text-base"
              />
            </div>
            <Button
              size="lg"
              className="h-12 shrink-0"
              icon={<Plus className="h-5 w-5" />}
              onClick={() => {
                setDetail(null);
                setCreating(true);
                reveal();
              }}
            >
              <span className="hidden sm:inline">Nuevo casillero</span>
              <span className="sm:hidden">Nuevo</span>
            </Button>
          </div>

          <div
            className="flex flex-wrap gap-1.5"
            role="tablist"
            aria-label="Filtrar casilleros"
          >
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors ${
                  filter === f.key
                    ? "bg-[var(--color-text)] text-[var(--color-surface)]"
                    : "bg-[var(--color-surface)] text-[var(--color-text-secondary)] ring-1 ring-[var(--color-border-strong)] hover:ring-[var(--color-text-soft)]"
                }`}
              >
                {f.label}
                <span className="tabular-nums opacity-70">{counts[f.key]}</span>
              </button>
            ))}
          </div>

          <Card noPadding className="overflow-hidden">
            {loading ? (
              <ul
                aria-busy="true"
                className="divide-y divide-[var(--color-border)]"
              >
                {[0, 1, 2, 3].map((i) => (
                  <li key={i} className="flex items-center gap-4 px-4 py-4">
                    <span className="h-4 w-24 animate-pulse rounded bg-[var(--color-surface-alt)]" />
                    <span className="h-4 flex-1 animate-pulse rounded bg-[var(--color-surface-alt)]" />
                  </li>
                ))}
              </ul>
            ) : visible.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                <PackageOpen
                  className="h-7 w-7 text-[var(--color-text-soft)]"
                  aria-hidden
                />
                <p className="text-sm font-medium text-[var(--color-text)]">
                  {q
                    ? `Nadie coincide con “${q}”.`
                    : filter === "all"
                      ? "Todavía no hay casilleros."
                      : "Ningún casillero en este filtro."}
                </p>
                <p className="max-w-xs text-sm text-[var(--color-text-muted)]">
                  {q
                    ? "Probá con el teléfono o el número NIC."
                    : "Creá el primero con su nombre y teléfono: el número NIC se asigna solo."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--color-border)]">
                {visible.map((r) => {
                  const selected = detail?.id === r.id;
                  return (
                    <li key={r.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => open(r.id)}
                        onKeyDown={(e) =>
                          (e.key === "Enter" || e.key === " ") &&
                          (e.preventDefault(), open(r.id))
                        }
                        aria-current={selected ? "true" : undefined}
                        className={`grid cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors sm:grid-cols-[7rem_1fr_auto_auto_auto] ${
                          selected
                            ? "bg-[var(--color-primary-50)]"
                            : "hover:bg-[var(--color-surface-muted)]"
                        } ${r.isActive ? "" : "opacity-60"}`}
                      >
                        <span className="font-mono text-sm font-semibold tabular-nums text-[var(--color-text)]">
                          {r.code}
                        </span>
                        <span className="col-span-2 row-start-2 min-w-0 sm:col-span-1 sm:row-start-auto">
                          <span className="block truncate text-sm font-medium text-[var(--color-text)]">
                            {r.displayName}
                          </span>
                          <span className="flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
                            {r.phone ?? "Sin teléfono"}
                            {r.deliveryMode === "HOME_DELIVERY" && (
                              <span className="inline-flex items-center gap-1">
                                <Truck className="h-3.5 w-3.5" aria-hidden />A
                                domicilio
                              </span>
                            )}
                            {!r.isActive && <span>· Desactivado</span>}
                          </span>
                        </span>
                        <span className="hidden sm:block">
                          <CountCell n={r.packages.waiting} label="en camino" />
                        </span>
                        <span className="hidden sm:block">
                          <CountCell
                            n={r.packages.ready}
                            label="listos"
                            strong
                          />
                        </span>
                        {/* Ancho fijo: sin teléfono no hay botón, y sin esto las columnas de al lado se corren. */}
                        <span className="col-start-2 row-start-1 flex justify-end sm:col-start-auto sm:row-start-auto sm:w-9">
                          <WhatsAppButton
                            url={r.whatsappUrl}
                            compact
                            label={`WhatsApp a ${r.displayName}`}
                          />
                        </span>
                        {(r.packages.waiting > 0 || r.packages.ready > 0) && (
                          <span className="col-span-2 row-start-3 text-xs text-[var(--color-text-muted)] sm:hidden">
                            {[
                              r.packages.waiting > 0 && `${r.packages.waiting} en camino`,
                              r.packages.ready > 0 && `${r.packages.ready} listo${r.packages.ready === 1 ? "" : "s"}`,
                            ].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        {/* Panel */}
        <div
          ref={panelRef}
          className="scroll-mt-4 space-y-4 lg:sticky lg:top-4 lg:self-start"
        >
          {creating ? (
            <CreatePanel
              onCreated={changed}
              onCancel={() => setCreating(false)}
            />
          ) : detail ? (
            <DetailPanel
              detail={detail}
              origin={origin}
              onChange={changed}
              onClose={() => setDetail(null)}
            />
          ) : (
            <Card className="space-y-2">
              <h2 className="text-sm font-semibold text-[var(--color-text)]">
                Dirección de envío en Miami
              </h2>
              <p className="text-sm text-[var(--color-text-muted)]">
                Es la misma para todos. Lo único que cambia es el nombre:{" "}
                <span className="font-mono">AereoBMcargo</span> o{" "}
                <span className="font-mono">MaritimoBMcargo</span> + el nombre
                del cliente pegado. Abrí un casillero para copiar la suya o
                mandársela por WhatsApp.
              </p>
              <ShippingAddress origin={origin} />
            </Card>
          )}
        </div>
      </div>
    </section>
  );
}
