"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Copy, LogOut, MapPin } from "lucide-react";
import { portalFetch } from "@/lib/portal/client";
import { EstadoPaquete } from "@/components/portal/estado-paquete";

type Card = {
  trackingCode: string;
  status: string;
  stageLabel: string;
  mode: string;
  weightLb: number | null;
  amount: string | null;
  branchName: string | null;
};
type CasilleroView = {
  casillero: string;
  name: string;
  ready: Card[];
  inTransit: Card[];
  delivered: Card[];
  readyTotal: string | null;
  shippingAddress: {
    recipientAir: string;
    recipientSea: string;
    line1: string;
    city: string;
    state: string;
    zip: string;
    phone?: string;
  } | null;
};

export default function CasilleroPage() {
  const router = useRouter();
  const [view, setView] = useState<CasilleroView | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDelivered, setShowDelivered] = useState(false);

  const load = useCallback(async () => {
    const res = await portalFetch<CasilleroView>("/api/portal/casillero");
    if (res.status === 401) {
      router.replace("/portal");
      return;
    }
    setView(res.data);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const logout = async () => {
    await portalFetch("/api/portal/auth/logout", { method: "POST" });
    router.replace("/portal");
  };

  if (loading) return <p style={{ marginTop: "2rem", color: "var(--color-text-muted)" }}>Cargando…</p>;
  if (!view) return null;

  return (
    <div style={{ marginTop: "0.5rem" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: "0.35rem" }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: "1.45rem", fontWeight: 600, margin: 0, fontFamily: "var(--font-display), Georgia, serif", letterSpacing: "-0.01em" }}>
            Hola, {view.name.split(" ")[0]}
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: "0.9rem", color: "var(--color-text-muted)", lineHeight: 1.45 }}>
            {resumen(view)}
          </p>
        </div>
        <button
          onClick={logout}
          style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "none", border: "none", color: "var(--color-text-soft, #78716C)", fontSize: "0.82rem", cursor: "pointer" }}
        >
          <LogOut size={14} /> Salir
        </button>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "0.9rem 0 1.5rem" }}>
        <span style={{ fontSize: "0.78rem", color: "var(--color-text-soft)" }}>Tu casillero</span>
        <span style={{ fontFamily: "var(--font-mono, monospace)", fontWeight: 600, fontSize: "0.95rem", letterSpacing: "0.03em" }}>
          {view.casillero}
        </span>
        <CopyButton value={view.casillero} label="el número de tu casillero" />
      </div>

      {view.shippingAddress && <AddressCard a={view.shippingAddress} />}

      <Group title="Listos para retirar" count={view.ready.length} accent="#047857">
        {view.ready.map((p) => (
          <PkgRow key={p.trackingCode} p={p} showAmount />
        ))}
        {view.ready.length > 0 && view.readyTotal && (
          <div style={{ textAlign: "right", fontSize: "0.9rem", fontWeight: 700, padding: "0.5rem 0.15rem 0" }}>
            Total a pagar: {view.readyTotal}
          </div>
        )}
        {view.ready.length === 0 && <Empty text="Nada para retirar todavía." />}
      </Group>

      <Group title="En camino" count={view.inTransit.length} accent="#0E7490">
        {view.inTransit.map((p) => (
          <PkgRow key={p.trackingCode} p={p} />
        ))}
        {view.inTransit.length === 0 && <Empty text="Sin paquetes en tránsito." />}
      </Group>

      <Group title="Entregados" count={view.delivered.length} accent="#78716C" collapsible open={showDelivered} onToggle={() => setShowDelivered((v) => !v)}>
        {showDelivered && view.delivered.map((p) => <PkgRow key={p.trackingCode} p={p} />)}
        {showDelivered && view.delivered.length === 0 && <Empty text="Sin entregas registradas." />}
      </Group>
    </div>
  );
}

function Group({
  title,
  count,
  accent,
  children,
  collapsible,
  open,
  onToggle,
}: {
  title: string;
  count: number;
  accent: string;
  children: React.ReactNode;
  collapsible?: boolean;
  open?: boolean;
  onToggle?: () => void;
}) {
  return (
    <section style={{ marginBottom: "1.5rem" }}>
      <button
        onClick={onToggle}
        disabled={!collapsible}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          width: "100%",
          background: "none",
          border: "none",
          padding: "0 0 0.5rem",
          cursor: collapsible ? "pointer" : "default",
          color: "var(--color-text, #1C1917)",
        }}
      >
        <span style={{ width: 9, height: 9, borderRadius: 999, background: accent, flexShrink: 0 }} />
        <span style={{ fontSize: "1rem", fontWeight: 600, fontFamily: "var(--font-display), Georgia, serif" }}>{title}</span>
        <span style={{
          fontSize: "0.75rem", fontWeight: 600, color: "var(--color-text-muted)",
          background: "var(--color-surface-alt)", borderRadius: 999, padding: "1px 8px",
          fontVariantNumeric: "tabular-nums",
        }}>{count}</span>
        {collapsible && (
          <ChevronRight
            size={16}
            style={{ marginLeft: "auto", transform: open ? "rotate(90deg)" : "none", transition: "transform .15s" }}
          />
        )}
      </button>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{children}</div>
    </section>
  );
}

function PkgRow({ p, showAmount }: { p: Card; showAmount?: boolean }) {
  return (
    <Link
      href={`/portal/paquete/${p.trackingCode}`}
      style={{
        display: "block",
        textDecoration: "none",
        color: "inherit",
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        borderRadius: 18,
        padding: "0.95rem 1rem",
        boxShadow: "var(--shadow-card)",
        transition: "box-shadow 200ms var(--ease-smooth), transform 140ms var(--ease-smooth)",
      }}
      className="hm-card-interactive"
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontFamily: "var(--font-mono, monospace)", fontWeight: 700, fontSize: "0.98rem", letterSpacing: "0.03em" }}>
          {p.trackingCode}
        </span>
        <ChevronRight size={16} color="var(--color-text-soft, #78716C)" />
      </div>
      <div style={{ marginTop: 8, marginBottom: 8 }}>
        <EstadoPaquete status={p.status} mode={p.mode} size="sm" />
      </div>
      <div style={{ display: "flex", gap: 12, fontSize: "0.82rem", color: "var(--color-text-muted, #57534E)", flexWrap: "wrap" }}>
        <span>{p.mode === "SEA" ? "Marítimo" : "Aéreo"}</span>
        {p.weightLb != null && <span>{p.weightLb.toFixed(1)} lb</span>}
        {p.branchName && <span>{p.branchName}</span>}
        {showAmount && p.amount && <span style={{ marginLeft: "auto", fontWeight: 700, color: "var(--color-text, #1C1917)" }}>{p.amount}</span>}
      </div>
    </Link>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p style={{
      fontSize: "0.85rem", color: "var(--color-text-muted)", margin: 0,
      padding: "0.9rem 1rem", borderRadius: 16,
      border: "1px dashed var(--color-border-strong)",
      background: "color-mix(in srgb, var(--color-surface) 55%, transparent)",
    }}>{text}</p>
  );
}

/** La dirección es la misma para todos; el nombre de la etiqueta dice la modalidad y quién es. */
function AddressCard({ a }: { a: NonNullable<CasilleroView["shippingAddress"]> }) {
  const rows: [string, string][] = [
    ["Nombre si lo mandás por avión", a.recipientAir],
    ["Nombre si lo mandás por barco", a.recipientSea],
    ["Dirección", a.line1],
    ["Ciudad, estado y ZIP", `${a.city}, ${a.state} ${a.zip}`],
    ["País", "Estados Unidos"],
    ...(a.phone ? ([["Teléfono", a.phone]] as [string, string][]) : []),
  ];
  const [open, setOpen] = useState(false);
  return (
    <section
      style={{
        marginBottom: "1.5rem", border: "1px solid var(--color-border)", borderRadius: 18,
        background: "var(--color-surface)", boxShadow: "var(--shadow-card)", overflow: "hidden",
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{
          display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left",
          background: "none", border: "none", cursor: "pointer", padding: "0.95rem 1rem",
          color: "var(--color-text)",
        }}
      >
        <MapPin size={18} style={{ flexShrink: 0, color: "var(--color-brand-600)" }} />
        <span style={{ minWidth: 0, flex: 1 }}>
          <span style={{ display: "block", fontSize: "0.95rem", fontWeight: 600, fontFamily: "var(--font-display), Georgia, serif" }}>
            Tu dirección en Estados Unidos
          </span>
          <span style={{ display: "block", fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: 2 }}>
            {open ? "Copiá cada línea tal cual en la tienda" : "Tocá para verla y copiarla"}
          </span>
        </span>
        <ChevronRight size={18} style={{ flexShrink: 0, transform: open ? "rotate(90deg)" : "none", transition: "transform .15s", color: "var(--color-text-soft)" }} />
      </button>
      {open && (
        <dl style={{ margin: 0, padding: "0 1rem 0.85rem" }}>
          <p style={{ margin: "0 0 0.4rem", fontSize: "0.8rem", color: "var(--color-text-muted)", lineHeight: 1.5 }}>
            El nombre dice si el paquete viene por avión o por barco: usá el que corresponda.
          </p>
          {rows.map(([label, value]) => (
            <CopyRow key={label} label={label} value={value} />
          ))}
          <p style={{ margin: "0.9rem 0 0.45rem", fontSize: "0.78rem", color: "var(--color-text-soft)" }}>
            Copiar la dirección completa:
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            <CopyAll label="Por avión" value={bloque(a, a.recipientAir)} />
            <CopyAll label="Por barco" value={bloque(a, a.recipientSea)} />
          </div>
        </dl>
      )}
    </section>
  );
}

/** La dirección entera, como se pega en el formulario de la tienda. */
function bloque(a: NonNullable<CasilleroView["shippingAddress"]>, nombre: string): string {
  return [nombre, a.line1, `${a.city}, ${a.state} ${a.zip}`, "Estados Unidos", a.phone]
    .filter(Boolean)
    .join("\n");
}

/** Copiar la dirección completa: el botón ancho que la gente busca primero. */
function CopyAll({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          /* sin permiso de portapapeles: cada línea se puede copiar aparte */
        }
      }}
      style={{
        flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
        border: "1px solid " + (copied ? "var(--color-success-200)" : "var(--color-brand-600)"),
        borderRadius: 999, padding: "9px 12px", cursor: "pointer",
        background: copied ? "var(--color-success-50)" : "var(--color-brand-600)",
        color: copied ? "var(--color-success-700)" : "#FFFDF9",
        fontSize: "0.8rem", fontWeight: 600,
        transition: "background 150ms ease, color 150ms ease, border-color 150ms ease",
      }}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {copied ? "Copiada" : label}
    </button>
  );
}

/** Lo que el cliente necesita saber de un vistazo, en una frase. */
function resumen(v: CasilleroView): string {
  const partes: string[] = [];
  if (v.ready.length) {
    partes.push(v.ready.length === 1 ? "1 paquete listo para retirar" : `${v.ready.length} paquetes listos para retirar`);
  }
  if (v.inTransit.length) {
    partes.push(v.inTransit.length === 1 ? "1 en camino" : `${v.inTransit.length} en camino`);
  }
  if (!partes.length) return "No tenés paquetes en curso. Cuando llegue uno a Doral, aparece acá.";
  const frase = partes.join(" y ") + ".";
  return v.ready.length && v.readyTotal ? `${frase} Total a pagar: ${v.readyTotal}.` : frase;
}

/** Botón de copiar con acuse visible; sin acuse, el cliente no sabe si copió. */
function CopyButton({ value, label, compact }: { value: string; label: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          /* sin permiso de portapapeles: el texto se puede seleccionar igual */
        }
      }}
      aria-label={`Copiar ${label}`}
      title={`Copiar ${label}`}
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5,
        border: "1px solid var(--color-border-strong)", borderRadius: 999,
        background: copied ? "var(--color-success-50)" : "var(--color-surface)",
        color: copied ? "var(--color-success-700)" : "var(--color-text-muted)",
        fontSize: "0.72rem", fontWeight: 600, cursor: "pointer",
        padding: compact ? "8px" : "4px 10px",
        transition: "background 150ms ease, color 150ms ease",
      }}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {compact ? null : copied ? "Copiado" : "Copiar"}
    </button>
  );
}

/** Una línea de la dirección con su botón de copiar y acuse visible. */
function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0.5rem 0", borderTop: "1px solid var(--color-border)" }}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <dt style={{ fontSize: "0.72rem", color: "var(--color-text-soft)" }}>{label}</dt>
        <dd style={{ margin: 0, fontFamily: "var(--font-mono, monospace)", fontSize: "0.88rem", userSelect: "all", overflowWrap: "anywhere" }}>
          {value}
        </dd>
      </div>
      <span style={{ flexShrink: 0 }}>
        <CopyButton value={value} label={label} compact />
      </span>
    </div>
  );
}
