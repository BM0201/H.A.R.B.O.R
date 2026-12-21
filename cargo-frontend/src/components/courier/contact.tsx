"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle, Phone } from "lucide-react";
import toast from "react-hot-toast";

/**
 * Piezas compartidas de las pantallas de paquetería: escribirle al cliente por
 * WhatsApp, llamarlo y copiar identificadores sin transcribirlos a mano.
 */

export type OriginAddress = { line1: string; city: string; state: string; zip: string; phone?: string };

const base =
  "inline-flex items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2";

/** wa.me con mensaje opcional ya escrito. */
export function whatsappHref(url: string, text?: string) {
  return text ? `${url}?text=${encodeURIComponent(text)}` : url;
}

export function WhatsAppButton({
  url,
  text,
  label = "WhatsApp",
  compact = false,
}: {
  url: string | null;
  text?: string;
  label?: string;
  compact?: boolean;
}) {
  if (!url) return null;
  return (
    <a
      href={whatsappHref(url, text)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={compact ? label : undefined}
      title={compact ? label : undefined}
      className={`${base} ${
        compact
          ? "h-9 w-9 text-[var(--color-whatsapp-bg)] hover:bg-[var(--color-whatsapp-bg)] hover:text-[var(--color-whatsapp-fg)]"
          : "h-9 px-3 bg-[var(--color-whatsapp-bg)] text-[var(--color-whatsapp-fg)] hover:bg-[var(--color-whatsapp-hover)]"
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      <MessageCircle className="h-4 w-4" aria-hidden />
      {!compact && label}
    </a>
  );
}

export function CallButton({ phone }: { phone: string | null }) {
  if (!phone) return null;
  return (
    <a
      href={`tel:${phone.replace(/[^\d+]/g, "")}`}
      className={`${base} h-9 px-3 bg-[var(--color-surface-alt)] text-[var(--color-text)] hover:bg-[var(--color-border)]`}
    >
      <Phone className="h-4 w-4" aria-hidden />
      Llamar
    </a>
  );
}

export function CopyButton({ value, label = "Copiar" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  const copy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 1400);
    } catch {
      toast.error("No se pudo copiar");
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className={`${base} h-8 px-2.5 text-[var(--color-primary-700)] hover:bg-[var(--color-primary-50)]`}
      aria-label={`${label}: ${value}`}
    >
      {done ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      {done ? "Copiado" : label}
    </button>
  );
}

/** "José Álvarez" → "JoseAlvarez": así va en la etiqueta (mismo criterio que la API). */
export function compactName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join("");
}

/** El mensaje que se le manda al cliente con su dirección para comprar. */
export function addressMessage(o: OriginAddress, name: string, code: string) {
  const n = compactName(name);
  return [
    `Hola ${name.split(" ")[0]}, esta es tu dirección para comprar en EE.UU. con BM Cargo:`,
    "",
    `Nombre (envío aéreo): AereoBMcargo ${n}`,
    `Nombre (envío marítimo): MaritimoBMcargo ${n}`,
    `Dirección: ${o.line1}`,
    `Ciudad: ${o.city}, ${o.state} ${o.zip}`,
    "País: Estados Unidos",
    ...(o.phone ? [`Teléfono: ${o.phone}`] : []),
    "",
    `Tu casillero: ${code}`,
  ].join("\n");
}
