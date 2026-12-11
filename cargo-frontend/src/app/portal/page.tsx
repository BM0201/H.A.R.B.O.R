"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { portalFetch } from "@/lib/portal/client";

/**
 * Ingreso al portal: número de casillero + código personal. El código lo da el
 * administrador de la sucursal al abrir el casillero (o uno nuevo si se olvida).
 * El mensaje de error es el mismo exista o no el casillero.
 */
const field = {
  width: "100%",
  padding: "0.85rem 0.9rem",
  fontSize: "1.05rem",
  fontFamily: "var(--font-mono, ui-monospace, monospace)",
  letterSpacing: "0.04em",
  borderRadius: 10,
  border: "1px solid var(--color-border-strong)",
  background: "var(--color-surface)",
  color: "var(--color-text)",
} as const;
const label = { display: "block", fontSize: "0.82rem", fontWeight: 600, margin: "0 0 6px" } as const;

export default function PortalIngresoPage() {
  const router = useRouter();
  const [casillero, setCasillero] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const ready = casillero.trim().length >= 3 && code.replace(/\D/g, "").length === 6;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setMsg(null);
    const res = await portalFetch<{ redirectTo: string }>("/api/portal/auth/login", {
      method: "POST",
      body: JSON.stringify({ casillero: casillero.trim().toUpperCase(), code }),
    });
    setBusy(false);
    if (res.ok && res.data) return router.replace(res.data.redirectTo);
    setMsg(res.error?.message ?? "Casillero o código incorrecto.");
  };

  return (
    <div style={{ marginTop: "1.5rem" }}>
      <h1 style={{ fontSize: "1.35rem", fontWeight: 700, margin: "0 0 0.4rem" }}>Entrá a tu casillero</h1>
      <p style={{ fontSize: "0.92rem", color: "var(--color-text-muted)", margin: "0 0 1.5rem" }}>
        Con tu número de casillero y el código personal que te dieron en la sucursal.
      </p>

      <form onSubmit={submit}>
        <label htmlFor="casillero" style={label}>
          Número de casillero
        </label>
        <input
          id="casillero"
          value={casillero}
          onChange={(e) => setCasillero(e.target.value)}
          placeholder="NIC-00001"
          autoFocus
          autoCapitalize="characters"
          autoComplete="username"
          spellCheck={false}
          style={field}
        />

        <label htmlFor="codigo" style={{ ...label, marginTop: "1rem" }}>
          Código personal
        </label>
        <input
          id="codigo"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, "").slice(0, 7))}
          placeholder="6 dígitos"
          inputMode="numeric"
          autoComplete="current-password"
          type="password"
          style={field}
        />

        {msg && (
          <p role="alert" style={{ color: "var(--color-danger-700, #B91C1C)", fontSize: "0.86rem", marginTop: 10 }}>
            {msg}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !ready}
          style={{
            marginTop: "1.1rem",
            width: "100%",
            padding: "0.9rem",
            fontSize: "1rem",
            fontWeight: 700,
            borderRadius: 10,
            border: "none",
            cursor: busy ? "wait" : "pointer",
            background: "var(--color-primary-500)",
            color: "#fff",
            opacity: busy || !ready ? 0.6 : 1,
          }}
        >
          {busy ? "Entrando…" : "Entrar"}
        </button>
      </form>

      <p style={{ fontSize: "0.8rem", color: "var(--color-text-soft)", marginTop: "1.75rem", lineHeight: 1.5 }}>
        ¿Olvidaste tu código? Pedí uno nuevo en la sucursal de BM Cargo. ¿No tenés casillero? Se abre en el mostrador.
      </p>
    </div>
  );
}
