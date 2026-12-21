"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { apiFetch, unwrapApiData } from "@/lib/client/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Barbería v1 — agenda del día, cobro y catálogo de servicios.
 * Un cliente sin cita es una cita que empieza ahora (la hora viene pre-cargada).
 */

type Service = { id: string; name: string; price: number; currency: "NIO" | "USD"; durationMin: number; isActive: boolean };
type Appointment = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: "BOOKED" | "DONE" | "CANCELLED" | "NO_SHOW";
  notes: string | null;
  customer: { id: string; displayName: string; phone: string | null };
  serviceItem: { name: string; price: number; currency: "NIO" | "USD" };
  barber: { id: string; fullName: string } | null;
};
type Data = {
  branches: { id: string; code: string; name: string }[];
  branchId: string | null;
  canManage: boolean;
  services: Service[];
  barbers: { id: string; fullName: string }[];
  appointments: Appointment[];
};
type CustomerOption = { id: string; displayName: string; phone: string | null };
type Method = "CASH" | "CARD" | "TRANSFER";

const STATUS_LABEL: Record<Appointment["status"], string> = {
  BOOKED: "Pendiente",
  DONE: "Atendida y cobrada",
  CANCELLED: "Cancelada",
  NO_SHOW: "No vino",
};

const money = (n: number, c: "NIO" | "USD") => `${c === "NIO" ? "C$" : "$"}${n.toFixed(2)}`;
const pad = (n: number) => String(n).padStart(2, "0");
const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localDateTime = (d: Date) => `${localDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const hour = (iso: string) => new Date(iso).toLocaleTimeString("es-NI", { hour: "2-digit", minute: "2-digit" });
const selectClass =
  "w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)]";

async function call<T>(url: string, init?: { method: string; body: unknown }): Promise<T | null> {
  const res = await apiFetch(url, init ? { method: init.method, body: JSON.stringify(init.body) } : undefined);
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    toast.error(json?.error?.message ?? "No se pudo completar la operación");
    return null;
  }
  return unwrapApiData(json) as T;
}

export default function BarbershopPage() {
  const [day, setDay] = useState(() => localDay(new Date()));
  const [branchId, setBranchId] = useState<string | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);

  const load = useCallback(async () => {
    const from = new Date(`${day}T00:00:00`);
    const to = new Date(from.getTime() + 86_400_000);
    const qs = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
    if (branchId) qs.set("branchId", branchId);
    const next = await call<Data>(`/api/barbershop?${qs}`);
    if (next) setData(next);
  }, [day, branchId]);

  const loadCustomers = useCallback(async () => {
    const res = await call<{ items: CustomerOption[] }>("/api/customers");
    if (res) setCustomers(res.items);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  if (!data) return <p className="text-sm text-[var(--color-text-muted)]">Cargando…</p>;

  if (!data.branchId) {
    return (
      <Card className="p-6">
        <p className="text-sm text-[var(--color-text-muted)]">
          Todavía no hay ninguna barbería. Un usuario master la crea en Sucursales eligiendo el tipo «Barbería».
        </p>
      </Card>
    );
  }

  const active = data.branchId;
  const vivas = data.appointments.filter((a) => a.status !== "CANCELLED").length;
  const write = (url: string, method: string, body: Record<string, unknown>) =>
    call<unknown>(url, { method, body: { ...body, branchId: active } });

  return (
    <section className="space-y-6 animate-fade-in-up">
      {data.branches.length > 1 && (
        <label className="text-sm text-[var(--color-text-secondary)]">
          Barbería
          <select className={selectClass} value={active} onChange={(e) => setBranchId(e.target.value)}>
            {data.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-sm font-semibold text-[var(--color-text)]">
            Agenda del día
            {/* Una cita cancelada ya no es trabajo del día. */}
            {vivas > 0 && (
              <span className="ml-2 font-normal text-[var(--color-text-muted)]">
                {vivas} cita{vivas === 1 ? "" : "s"}
              </span>
            )}
          </h2>
          <Input id="agenda-day" label="Día" type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
        </div>
        {data.appointments.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">
            Sin citas para este día. Agendá una acá abajo; si el cliente ya está sentado, la hora
            viene puesta.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-border)]">
            {data.appointments.map((a) => (
              <AppointmentRow
                key={a.id}
                appointment={a}
                onCharge={async (method) => {
                  if (await write(`/api/barbershop/appointments/${a.id}/charge`, "POST", { method })) {
                    toast.success("Cobrado");
                    void load();
                  }
                }}
                onClose={async (status) => {
                  if (await write(`/api/barbershop/appointments/${a.id}`, "PATCH", { status })) void load();
                }}
              />
            ))}
          </ul>
        )}
      </Card>

      <BookForm
        day={day}
        services={data.services.filter((s) => s.isActive)}
        barbers={data.barbers}
        customers={customers}
        onBook={async (body) => {
          const ok = await write("/api/barbershop/appointments", "POST", body);
          if (ok) {
            toast.success("Cita agendada");
            void load();
            if (body.newCustomer) void loadCustomers();
          }
          return Boolean(ok);
        }}
      />

      {data.canManage && (
        <ServicesAdmin
          services={data.services}
          onCreate={async (body) => {
            const ok = await write("/api/barbershop/services", "POST", body);
            if (ok) void load();
            return Boolean(ok);
          }}
          onToggle={async (s) => {
            if (await write(`/api/barbershop/services/${s.id}`, "PATCH", { isActive: !s.isActive })) void load();
          }}
        />
      )}
    </section>
  );
}

function BookForm({
  day,
  services,
  barbers,
  customers,
  onBook,
}: {
  day: string;
  services: Service[];
  barbers: Data["barbers"];
  customers: CustomerOption[];
  onBook: (body: Record<string, unknown> & { newCustomer?: unknown }) => Promise<boolean>;
}) {
  const [who, setWho] = useState("");
  const [phone, setPhone] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [barberId, setBarberId] = useState("");
  const [when, setWhen] = useState(() => localDateTime(new Date()));
  // Si mira el martes, la cita nueva es del martes: la hora se mantiene.
  useEffect(() => {
    setWhen((prev) => `${day}T${prev.slice(11) || localDateTime(new Date()).slice(11)}`);
  }, [day]);
  const [saving, setSaving] = useState(false);

  const label = (c: CustomerOption) => `${c.displayName}${c.phone ? ` · ${c.phone}` : ""}`;
  const byLabel = useMemo(() => new Map(customers.map((c) => [label(c), c.id])), [customers]);
  const existingId = byLabel.get(who.trim());
  const service = serviceId || services[0]?.id || "";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onBook({
      serviceItemId: service,
      barberUserId: barberId || null,
      startsAt: new Date(when).toISOString(),
      ...(existingId ? { customerId: existingId } : { newCustomer: { name: who.trim(), phone } }),
    });
    setSaving(false);
    if (ok) {
      setWho("");
      setPhone("");
      setWhen(`${day}T${localDateTime(new Date()).slice(11)}`);
    }
  };

  if (services.length === 0) {
    return (
      <Card className="p-4">
        <p className="text-sm text-[var(--color-text-muted)]">
          Esta barbería todavía no tiene servicios activos. El admin los agrega abajo.
        </p>
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <form onSubmit={submit} className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--color-text)]">Nueva cita</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            id="appt-customer"
            label="Cliente"
            list="appt-customers"
            value={who}
            onChange={(e) => setWho(e.target.value)}
            required
            minLength={3}
            hint={existingId ? "Cliente existente" : "Elegí uno de la lista o escribí un nombre nuevo"}
          />
          <datalist id="appt-customers">
            {customers.map((c) => (
              <option key={c.id} value={label(c)} />
            ))}
          </datalist>
          {!existingId && (
            <Input
              id="appt-phone"
              label="Teléfono"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              hint="Es un cliente nuevo: queda guardado con este número."
            />
          )}
          <label className="space-y-1 text-sm font-medium text-[var(--color-text-secondary)]">
            Servicio
            <select className={selectClass} value={service} onChange={(e) => setServiceId(e.target.value)}>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {money(s.price, s.currency)} · {s.durationMin} min
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-[var(--color-text-secondary)]">
            Quién atiende
            <select className={selectClass} value={barberId} onChange={(e) => setBarberId(e.target.value)}>
              <option value="">Sin asignar</option>
              {barbers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.fullName}
                </option>
              ))}
            </select>
          </label>
          <Input
            id="appt-when"
            label="Fecha y hora"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            required
          />
        </div>
        <Button type="submit" loading={saving}>
          Agendar
        </Button>
      </form>
    </Card>
  );
}

function AppointmentRow({
  appointment: a,
  onCharge,
  onClose,
}: {
  appointment: Appointment;
  onCharge: (method: Method) => Promise<void>;
  onClose: (status: "CANCELLED" | "NO_SHOW") => Promise<void>;
}) {
  const [method, setMethod] = useState<Method>("CASH");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    await fn();
    setBusy(false);
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span className="min-w-0">
        <span className="block text-sm font-semibold tabular-nums text-[var(--color-text)]">
          {hour(a.startsAt)}–{hour(a.endsAt)} · {a.customer.displayName}
        </span>
        <span className="block text-xs text-[var(--color-text-muted)]">
          {a.serviceItem.name} · {money(a.serviceItem.price, a.serviceItem.currency)}
          {a.barber ? ` · ${a.barber.fullName}` : ""}
          {a.customer.phone ? ` · ${a.customer.phone}` : ""}
        </span>
      </span>
      {a.status === "BOOKED" ? (
        <span className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Forma de pago"
            className={`${selectClass} w-auto`}
            value={method}
            onChange={(e) => setMethod(e.target.value as Method)}
          >
            <option value="CASH">Efectivo</option>
            <option value="CARD">Tarjeta</option>
            <option value="TRANSFER">Transferencia</option>
          </select>
          <Button type="button" loading={busy} onClick={() => run(() => onCharge(method))}>
            Cobrar
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => run(() => onClose("NO_SHOW"))}>
            No vino
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => run(() => onClose("CANCELLED"))}>
            Cancelar
          </Button>
        </span>
      ) : (
        <span className="text-xs font-medium text-[var(--color-text-muted)]">{STATUS_LABEL[a.status]}</span>
      )}
    </li>
  );
}

function ServicesAdmin({
  services,
  onCreate,
  onToggle,
}: {
  services: Service[];
  onCreate: (body: Record<string, unknown>) => Promise<boolean>;
  onToggle: (s: Service) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [duration, setDuration] = useState("30");
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onCreate({ name, price: Number(price), durationMin: Number(duration) });
    setSaving(false);
    if (ok) {
      toast.success("Servicio agregado");
      setName("");
      setPrice("");
    }
  };

  return (
    <Card className="space-y-3 p-4">
      <h2 className="text-sm font-semibold text-[var(--color-text)]">Servicios</h2>
      <ul className="divide-y divide-[var(--color-border)]">
        {services.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm text-[var(--color-text)]">
            <span className={s.isActive ? "" : "text-[var(--color-text-muted)] line-through"}>
              {s.name} · {money(s.price, s.currency)} · {s.durationMin} min
            </span>
            <Button type="button" variant="ghost" onClick={() => onToggle(s)}>
              {s.isActive ? "Desactivar" : "Activar"}
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-4">
        <Input id="svc-name" label="Servicio nuevo" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
        <Input id="svc-price" label="Precio (C$)" type="number" min="0.01" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} required />
        <Input id="svc-duration" label="Duración (min)" type="number" min="5" max="480" step="5" value={duration} onChange={(e) => setDuration(e.target.value)} required />
        <Button type="submit" loading={saving}>
          Agregar
        </Button>
      </form>
    </Card>
  );
}
