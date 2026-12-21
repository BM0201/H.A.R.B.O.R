"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type { CSSProperties, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, unwrapApiData, type ApiResponse } from "@/lib/client/api";
import { resolveRoleHome } from "@/modules/rbac/role-routing";
import { TurnstileWidget, resetTurnstile } from "@/components/security/turnstile-widget";
import { portalFetch } from "@/lib/portal/client";
import { HarborMark } from "@/components/brand/harbor-mark";

/** Forma de un número de casillero (NIC-00012). Lo que no tenga esta forma es un usuario del personal. */
const CASILLERO_RE = /^[A-Za-z]{2,4}-?\d{3,6}$/;

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/* ── Light palette ──────────────────────────────────────────────────── */
const C = {
  base:      "#F2EEE6",
  surface:   "#F8F5EE",
  surfaceHi: "#FFFDF9",
  border:    "#E6DFD3",
  borderMid: "#D3C9B9",
  ink:       "#1E1B16",
  ink2:      "#3C362D",
  ink3:      "#6E6757",
  accent:    "#0E7490",
  accentHi:  "#0E8FAD",
  accentLo:  "#155E75",
  accentDim: "rgba(14,116,144,0.10)",
  success:          "#2D7D46",   successText:    "#1A4D2C",
  info:             "#2C5F8A",   infoText:       "#1A3A55",
  warning:          "#A36A0E",   warningText:    "#5C3B08",
  inactive:         "#7A7873",   inactiveText:   "#4A4944",
  brandAccent:      "#B5651D",   brandText:      "#6B3C11",
  catInventario:    "#5C8A6E",   catText:        "#355241",
  roleAdmin:        "#5B4A8A",   roleAdminText:  "#352B52",
  ink2OnBase:       "#3C362D",   ink3OnBase:       "#6E6757",
  ink2OnSurface:    "#3C362D",   ink3OnSurface:    "#6E6757",
  ink2OnSurfaceHi:  "#3C362D",   ink3OnSurfaceHi:  "#6E6757",
  green:     "#2D7D46",
  danger:    "#B91C1C",   dangerDim: "rgba(185,28,28,0.07)",   dangerLine: "rgba(185,28,28,0.22)",
} as const;

/* ── Dark palette ───────────────────────────────────────────────────── */
const CD = {
  base:      "#191714",
  surface:   "#1D1A16",
  surfaceHi: "#211E1A",
  border:    "#332E27",
  borderMid: "#473F35",
  ink:       "#F6F1E8",
  ink2:      "#DCD4C7",
  ink3:      "#ADA396",
  accent:    "#0E7490",
  accentHi:  "#0E8FAD",
  accentLo:  "#155E75",
  accentDim: "rgba(60,195,220,0.18)",
  success:          "#34D399",   successText:    "#34D399",
  info:             "#22D3EE",   infoText:       "#22D3EE",
  warning:          "#FBBF24",   warningText:    "#FBBF24",
  inactive:         "#8794A0",   inactiveText:   "#8794A0",
  brandAccent:      "#FB923C",   brandText:      "#FB923C",
  catInventario:    "#4ADE80",   catText:        "#4ADE80",
  roleAdmin:        "#A78BFA",   roleAdminText:  "#A78BFA",
  ink2OnBase:       "#DCD4C7",   ink3OnBase:       "#ADA396",
  ink2OnSurface:    "#DCD4C7",   ink3OnSurface:    "#ADA396",
  ink2OnSurfaceHi:  "#DCD4C7",   ink3OnSurfaceHi:  "#ADA396",
  green:     "#34D399",
  danger:    "#F87171",   dangerDim: "rgba(248,113,113,0.10)", dangerLine: "rgba(248,113,113,0.28)",
} as const;

/* ── Triangle nodes (overlay animation) ──────────────────────────── */
const NODES = [
  { cx: 12, cy: 54.5 },
  { cx: 36, cy: 54.5 },
  { cx: 60, cy: 54.5 },
];

/* ── Last-access formatter ────────────────────────────────────────── */
function fmtAcceso(ts: string | null): string {
  if (!ts) return "Primer acceso";
  const d   = new Date(parseInt(ts));
  const now = new Date();
  const hora = d.toLocaleTimeString("es-NI", { hour: "2-digit", minute: "2-digit", hour12: true });
  if (now.toDateString() === d.toDateString())
    return `Hoy, ${hora}`;
  if (new Date(now.getTime() - 86400000).toDateString() === d.toDateString())
    return `Ayer, ${hora}`;
  return `${d.toLocaleDateString("es-NI", { day: "2-digit", month: "short" })}, ${hora}`;
}

type LoginStep = "credentials" | "mfa";

/* ── Page ─────────────────────────────────────────────────────────── */
export default function LoginPage() {
  const router = useRouter();

  /* Theme — reads saved preference from HTML data-theme, no forced override */
  const [isDark, setIsDark] = useState(() =>
    typeof document !== "undefined" && document.documentElement.dataset.theme === "dark"
  );
  useEffect(() => {
    const observer = new MutationObserver(() =>
      setIsDark(document.documentElement.dataset.theme === "dark")
    );
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  const p = isDark ? CD : C;

  /* Style helpers — close over current palette */
  const LABEL_S: CSSProperties = {
    display: "block",
    fontSize: "12.5px",
    fontWeight: 600,
    color: p.ink2,
    letterSpacing: "0",
    marginBottom: "7px",
  };

  function inputS(hasErr: boolean, extraPad?: string): CSSProperties {
    return {
      width: "100%",
      background: p.surfaceHi,
      border: `1px solid ${hasErr ? p.danger : p.borderMid}`,
      borderRadius: "12px",
      color: p.ink,
      fontFamily: "var(--font-mono), ui-monospace, monospace",
      fontSize: "15px",
      letterSpacing: "0.02em",
      padding: extraPad ?? "12px 14px 12px 38px",
      outline: "none",
      boxShadow: hasErr ? `0 0 0 3px ${p.dangerDim}` : "none",
      transition: "border-color 150ms ease, box-shadow 150ms ease",
    };
  }

  /* Session check */
  const [checking,   setChecking]   = useState(true);

  /* Corner info */
  const [lastAcceso, setLastAcceso] = useState("—");

  /* Form state */
  const [step,       setStep]       = useState<LoginStep>("credentials");
  const [username,   setUsername]   = useState("");
  const [password,   setPassword]   = useState("");
  const [showPwd,    setShowPwd]    = useState(false);
  // Acceso único en dos pasos: 1) casillero o usuario; 2) los últimos 4 dígitos
  // del teléfono (cliente) o la contraseña (personal). El paso 2 se muestra
  // SIEMPRE sin consultar al servidor: no revela qué casilleros o usuarios existen.
  const [askSecret,  setAskSecret]  = useState(false);
  const isCasillero = CASILLERO_RE.test(username.trim());
  // El enlace que BM Cargo le manda al cliente trae su casillero: /login?c=NIC-00012 → directo al código.
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("c")?.trim() ?? "";
    if (CASILLERO_RE.test(c)) { setUsername(c.toUpperCase()); setAskSecret(true); }
  }, []);
  const [mfaCode,    setMfaCode]    = useState("");
  const [pending,    setPending]    = useState("");
  const [fullName,   setFullName]   = useState("");
  const [error,      setError]      = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errUser,    setErrUser]    = useState(false);
  const [errPass,    setErrPass]    = useState(false);
  const [btnHov,     setBtnHov]     = useState(false);

  /* Challenge anti-bot (Turnstile) — se activa tras fallos repetidos */
  const [requiresChallenge, setRequiresChallenge] = useState(false);
  const [turnstileToken,    setTurnstileToken]    = useState<string | null>(null);
  const handleTurnstileToken = useCallback((token: string | null) => setTurnstileToken(token), []);

  /* Animation refs */
  const ovRef   = useRef<HTMLDivElement>(null);
  const svgRef  = useRef<SVGSVGElement>(null);
  const dotRef  = useRef<SVGCircleElement>(null);
  const nomRef  = useRef<HTMLParagraphElement>(null);
  const sucRef  = useRef<HTMLParagraphElement>(null);
  const progRef = useRef<HTMLDivElement>(null);

  /* ── Session check + redirect if already authenticated ─────────── */
  useEffect(() => {
    let cancelled = false;
    apiFetch("/api/auth/session")
      .then(async (r) => (r.ok ? r.json() : null))
      .then((raw) => {
        if (cancelled || !raw) return;
        const data = unwrapApiData(raw);
        if (data?.authenticated && data.user) {
          router.replace(resolveRoleHome(data.user.roleCode, data.user.globalRoles ?? []));
        }
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setChecking(false); });
    return () => { cancelled = true; };
  }, [router]);

  /* ── Last access from localStorage ─────────────────────────────── */
  useEffect(() => {
    setLastAcceso(fmtAcceso(localStorage.getItem("harbor_ultimo_acceso")));
  }, []);

  /* ── Transition animation ───────────────────────────────────────── */
  function playTransition(userName: string, onDone: () => void) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      localStorage.setItem("harbor_ultimo_acceso", Date.now().toString());
      setLastAcceso(fmtAcceso(Date.now().toString()));
      onDone();
      return;
    }
    const ov   = ovRef.current;
    const svg  = svgRef.current;
    const dot  = dotRef.current;
    const nom  = nomRef.current;
    const suc  = sucRef.current;
    const prog = progRef.current;
    if (!ov || !svg || !dot || !nom || !suc) { onDone(); return; }

    const firstName = userName.split(" ")[0] ?? userName;

    dot.setAttribute("cx", "36");
    dot.setAttribute("cy", "12");
    svg.style.cssText  = "";
    nom.style.cssText  = "";
    suc.style.cssText  = "";
    nom.textContent    = "Bienvenido de vuelta";
    suc.textContent    = firstName;
    if (prog) prog.style.cssText = "";

    ov.style.display    = "flex";
    ov.style.opacity    = "0";
    ov.style.transition = "opacity 220ms ease";
    nom.style.animation = "hmFadeInUp 400ms ease 350ms both";
    suc.style.animation = "hmFadeInUp 450ms ease 520ms both";
    if (prog) {
      prog.style.animation = "hmProgress 2200ms cubic-bezier(0.1,0,0.3,1) 100ms both";
    }
    requestAnimationFrame(() => requestAnimationFrame(() => { ov.style.opacity = "1"; }));

    [1, 2, 0].forEach((ni, i) => {
      setTimeout(() => {
        dot.setAttribute("cx", String(NODES[ni].cx));
        dot.setAttribute("cy", String(NODES[ni].cy));
      }, 700 * (i + 1));
    });

    setTimeout(() => {
      svg.style.transition = "opacity 400ms ease";
      svg.style.opacity    = "0";
      nom.style.transition = "opacity 350ms ease 50ms";
      nom.style.opacity    = "0";
      suc.style.transition = "opacity 350ms ease";
      suc.style.opacity    = "0";

      /* Use current theme bg color to avoid flash between login and splash */
      const loginBg = document.documentElement.dataset.theme === "dark" ? "#12171B" : "#EBEEF0";
      document.documentElement.style.backgroundColor = loginBg;
      document.body.style.backgroundColor = loginBg;

      onDone();
      localStorage.setItem("harbor_ultimo_acceso", Date.now().toString());
      setLastAcceso(fmtAcceso(Date.now().toString()));

      setTimeout(() => {
        ov.style.transition = "opacity 500ms ease";
        ov.style.opacity    = "0";
      }, 700);

      setTimeout(() => {
        ov.style.display   = "none";
        svg.style.cssText  = "";
        nom.style.cssText  = "";
        suc.style.cssText  = "";
        if (prog) prog.style.cssText = "";
        dot.setAttribute("cx", "36");
        dot.setAttribute("cy", "12");
        document.documentElement.style.backgroundColor = "";
        document.body.style.backgroundColor = "";
      }, 1300);
    }, 2300);
  }

  /* ── Credentials submit ─────────────────────────────────────────── */
  async function handleCredentials(e: FormEvent) {
    e.preventDefault();
    let ok = true;
    if (!username.trim()) { setErrUser(true); ok = false; }
    if (ok && !askSecret) { setAskSecret(true); setError(null); return; }
    if (!password)        { setErrPass(true); ok = false; }
    if (!ok) return;

    setSubmitting(true);
    setError(null);

    // Cliente: casillero + últimos 4 del teléfono → su casillero (sesión propia del portal).
    if (isCasillero) {
      const res = await portalFetch("/api/portal/auth/login", {
        method: "POST",
        body: JSON.stringify({ casillero: username.trim().toUpperCase(), code: password }),
      });
      if (res.ok) { window.location.assign("/portal/casillero"); return; }
      setError(res.error?.message ?? "No coincide. El código son los últimos 4 dígitos del teléfono que le diste a BM Cargo.");
      setSubmitting(false);
      return;
    }

    let dest         = "";
    let playAnim     = false;
    let resolvedName = "";

    try {
      const res  = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          password,
          ...(turnstileToken ? { turnstileToken } : {}),
        }),
      });
      const json = await res.json() as ApiResponse<{
        redirectTo?: string;
        mfaRequired?: boolean;
        pendingToken?: string;
        fullName?: string;
      }>;

      if (!res.ok) {
        const errBody = !json.ok && "error" in json && typeof json.error === "object" && json.error
          ? json.error as { code?: string; message?: string; details?: { requiresChallenge?: boolean } }
          : null;
        let msg = errBody?.message
          ?? (res.status === 401 ? "Usuario o contraseña inválidos." : "No se pudo iniciar sesión.");

        // El backend avisa cuando el próximo intento exige challenge Turnstile.
        if (errBody?.code === "CHALLENGE_REQUIRED" || errBody?.details?.requiresChallenge) {
          setRequiresChallenge(true);
          // Config asimétrica: el servidor exige el challenge pero este cliente
          // no tiene la site key para renderizar el widget — sin este aviso el
          // usuario quedaría bloqueado sin explicación.
          if (!TURNSTILE_SITE_KEY && errBody?.code === "CHALLENGE_REQUIRED") {
            msg = "El servidor exige verificación de seguridad, pero este cliente no la tiene configurada (NEXT_PUBLIC_TURNSTILE_SITE_KEY). Contacta al administrador.";
          }
        }
        // Los tokens de Turnstile son de un solo uso — pedir uno nuevo.
        setTurnstileToken(null);
        resetTurnstile();

        setError(msg);
        setSubmitting(false);
        return;
      }

      const data = unwrapApiData(json);

      if (data.mfaRequired && data.pendingToken) {
        setPending(data.pendingToken);
        if (data.fullName) { setFullName(data.fullName); }
        setStep("mfa");
        setSubmitting(false);
        return;
      }

      if (!data.redirectTo) {
        setError("No se pudo iniciar sesión. Inténtalo de nuevo.");
        setSubmitting(false);
        return;
      }

      dest         = data.redirectTo;
      resolvedName = data.fullName || username;
      if (data.fullName) setFullName(data.fullName);
      playAnim     = true;
    } catch {
      setError("No se pudo iniciar sesión. Verifica tu conexión e inténtalo de nuevo.");
      setSubmitting(false);
    }

    if (playAnim) {
      playTransition(resolvedName, () => {
        router.push(dest as Parameters<typeof router.push>[0]);
        router.refresh();
      });
    }
  }

  /* ── MFA submit ─────────────────────────────────────────────────── */
  async function handleMfa(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    let dest         = "";
    let playAnim     = false;
    let resolvedName = fullName || username;

    try {
      const res  = await apiFetch("/api/auth/mfa", {
        method: "POST",
        body: JSON.stringify({ pendingToken: pending, code: mfaCode.trim() }),
      });
      const json = await res.json() as ApiResponse<{ redirectTo: string; fullName?: string }>;

      if (!res.ok) {
        const msg =
          !json.ok && "error" in json &&
          typeof json.error === "object" && json.error && "message" in json.error
            ? (json.error as { message: string }).message : "Código incorrecto.";
        setError(msg);
        setMfaCode("");
        setSubmitting(false);
        return;
      }

      const mfaData = unwrapApiData(json);
      dest = mfaData.redirectTo;
      if (mfaData.fullName) { resolvedName = mfaData.fullName; setFullName(mfaData.fullName); }
      playAnim = true;
    } catch {
      setError("No se pudo verificar el código. Verifica tu conexión e inténtalo de nuevo.");
      setSubmitting(false);
    }

    if (playAnim) {
      playTransition(resolvedName, () => {
        router.push(dest as Parameters<typeof router.push>[0]);
        router.refresh();
      });
    }
  }

  /* ── Session spinner ────────────────────────────────────────────── */
  if (checking) {
    // Tokens, no la paleta en JS: esto se pinta también en el servidor, que no
    // sabe el tema, y con colores fijos React avisaba de hidratación.
    return (
      <div style={{ minHeight: "100dvh", background: "var(--color-page-bg)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{
          width: "1.25rem", height: "1.25rem", borderRadius: "50%",
          border: "2px solid var(--color-border)", borderTopColor: p.accent,
          animation: "hmSpin 0.7s linear infinite",
        }} />
        <style>{`@keyframes hmSpin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  /* ── Submit button ──────────────────────────────────────────────── */
  const submitBtn = (label: string, loadingLabel: string) => (
    <button
      type="submit"
      disabled={submitting}
      onMouseEnter={() => setBtnHov(true)}
      onMouseLeave={() => setBtnHov(false)}
      style={{
        width: "100%",
        marginTop: "1.25rem",
        padding: "13px 20px",
        background: submitting ? p.accentLo : btnHov ? p.accentLo : p.accent,
        boxShadow: btnHov && !submitting
          ? "0 2px 4px rgba(16,57,74,0.22), 0 14px 26px -12px rgba(16,57,74,0.55)"
          : "0 1px 2px rgba(16,57,74,0.20), 0 7px 16px -10px rgba(16,57,74,0.45)",
        transform: btnHov && !submitting ? "translateY(-1px)" : "none",
        transition: "background 160ms ease, box-shadow 200ms ease, transform 160ms ease",
        color: "#fff",
        fontFamily: "'Inter', system-ui, sans-serif",
        fontSize: "14.5px",
        fontWeight: 600,
        border: "none",
        borderRadius: "14px",
        cursor: submitting ? "not-allowed" : "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "7px",
        opacity: submitting ? 0.75 : 1,
      }}
    >
      {submitting ? (
        <>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"
            style={{ animation: "hmSpin 0.75s linear infinite" }} aria-hidden>
            <circle cx="8" cy="8" r="6" strokeDasharray="22 16" strokeLinecap="round"/>
          </svg>
          {loadingLabel}
        </>
      ) : (
        <>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M6 3H3a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h3" strokeLinecap="round"/>
            <path d="M10.5 11L13.5 8l-3-3" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M13.5 8H6" strokeLinecap="round"/>
          </svg>
          {label}
        </>
      )}
    </button>
  );

  /* ── Error box ──────────────────────────────────────────────────── */
  const errBox = (msg: string) => (
    <div style={{
      display: "flex", alignItems: "flex-start", gap: "8px",
      padding: "11px 14px", marginBottom: "1rem",
      background: p.dangerDim,
      border: `1px solid ${p.dangerLine}`,
      borderRadius: "12px", fontSize: "12.5px", lineHeight: 1.45, color: p.danger,
    }}>
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"
        style={{ flexShrink: 0, marginTop: "1px" }} aria-hidden>
        <circle cx="8" cy="8" r="6.5"/>
        <path d="M8 5v3.5M8 11h.01" strokeLinecap="round"/>
      </svg>
      <span>{msg}</span>
    </div>
  );

  /* ── Texture values (dark-adaptive) ─────────────────────────────── */
  // Grano de papel (la misma textura que el resto del sistema) y un resplandor
  // cálido tras la tarjeta: profundidad por luz, no por retícula.
  const dotTex = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23g)' opacity='0.055'/%3E%3C/svg%3E\")";
  const dotOp  = isDark ? 0.35 : 0.5;
  const glow   = isDark
    ? "radial-gradient(62rem 40rem at 50% 18%, rgba(34,169,198,0.10), transparent 70%)"
    : "radial-gradient(62rem 40rem at 50% 18%, rgba(255,250,240,0.95), transparent 70%)";

  /* ── Render ─────────────────────────────────────────────────────── */
  return (
    <>
      <style>{`
        @keyframes hmSpin     { to { transform: rotate(360deg); } }
        @keyframes hmPulse    { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes hmFadeInUp { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
        @keyframes hmProgress { from{width:0%} to{width:100%} }
        @media (prefers-reduced-motion: reduce) {
          #hm-red-dot { transition: none !important; }
          #hm-ov-svg  { transition: none !important; }
        }
        /* !important: el campo lleva estilos en línea y si no, el foco no se ve. */
        .hm-lg input:focus {
          border-color: ${p.accent} !important;
          box-shadow: 0 0 0 3px ${p.accentDim} !important;
        }
        .hm-lg button:focus-visible, .hm-lg a:focus-visible {
          outline: 2px solid ${p.accent};
          outline-offset: 2px;
        }
        .hm-lg ::selection { background: ${p.accentDim}; color: ${p.ink}; }
        .hm-lg input { caret-color: ${p.accent}; }
        @media (max-width: 520px) {
          .hm-lg { grid-template-columns: 1fr !important; padding: 1.25rem !important; }
          .hm-mn { grid-column: 1 !important; }
          .hm-cr { display: none !important; }
        }
      `}</style>

      {/* ── Background + grid layout ──────────────────────────────── */}
      <div
        className="hm-lg"
        style={{
          minHeight: "100dvh",
          background: p.base,
          display: "grid",
          gridTemplateColumns: "1fr 420px 1fr",
          gridTemplateRows: "1fr auto 1fr",
          padding: "2rem",
          position: "relative",
          fontFamily: "'Inter', system-ui, sans-serif",
          fontSize: "15px",
          color: p.ink,
          WebkitFontSmoothing: "antialiased",
          overflow: "hidden",
        }}
      >
        {/* Resplandor cálido tras la tarjeta */}
        <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none", background: glow }} />
        {/* Grano de papel */}
        <div aria-hidden style={{
          position: "absolute", inset: 0, pointerEvents: "none",
          backgroundImage: dotTex, opacity: dotOp,
        }} />

        {/* ── Main card ─────────────────────────────────────────────── */}
        <main className="hm-mn" style={{ gridColumn: 2, gridRow: 2, position: "relative", zIndex: 1 }}>

          {/* Logo */}
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "2rem" }}>
            <HarborMark size={46} ink={p.ink} wave={p.ink3OnBase} accent={p.accent} />
            <div style={{ display: "flex", flexDirection: "column", gap: "1px", lineHeight: 1 }}>
              <span style={{
                fontFamily: "var(--font-display), Georgia, serif",
                fontWeight: 600, fontSize: "30px", letterSpacing: "-0.005em", color: p.ink,
              }}>
                HARBOR
              </span>
              <span style={{ fontSize: "11px", color: p.ink3, lineHeight: 1.5, marginTop: "3px" }}>
                Courier aéreo y marítimo de BM Cargo
              </span>
            </div>
          </div>

          {/* Card */}
          <div style={{
            background: p.surfaceHi,
            border: `1px solid ${p.border}`,
            borderRadius: "22px",
            overflow: "hidden",
            boxShadow: isDark
              ? "0 2px 6px rgba(0,0,0,0.45), 0 28px 56px -24px rgba(0,0,0,0.80)"
              : "0 2px 6px -2px rgba(74,58,38,0.08), 0 32px 64px -28px rgba(74,58,38,0.30)",
          }}>
            {/* Card body */}
            <div style={{ padding: "1.75rem 1.75rem 1.5rem" }}>

              {step === "credentials" ? (
                <>
                  <h1 style={{
                    fontFamily: "var(--font-display), Georgia, serif",
                    fontSize: "22px", fontWeight: 600, color: p.ink,
                    letterSpacing: "-0.01em", lineHeight: 1.2,
                    marginBottom: askSecret ? "4px" : "1.5rem",
                  }}>
                    {askSecret && !isCasillero ? "Entrá al sistema" : "Entrá a tu casillero"}
                  </h1>
                  {askSecret && (
                    <p style={{ fontSize: "13px", color: p.ink2, marginBottom: "1.5rem", lineHeight: 1.5 }}>
                      {isCasillero
                        ? "Confirmá que sos vos con los últimos 4 dígitos de tu teléfono."
                        : "Escribí tu contraseña para entrar."}
                    </p>
                  )}

                  <form onSubmit={handleCredentials} noValidate>
                    {/* Username */}
                    <div style={{ marginBottom: ".875rem" }}>
                      {/* Ya sabemos quién es: al personal no se le llama "casillero". */}
                      <label htmlFor="login-id" style={LABEL_S}>
                        {askSecret && !isCasillero ? "Usuario" : "Casillero"}
                      </label>
                      <div style={{ position: "relative" }}>
                        <svg aria-hidden style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)", width: "14px", height: "14px", color: p.ink3, pointerEvents: "none" }} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <circle cx="8" cy="5.5" r="2.5"/>
                          <path d="M2 13c0-3 2-5 6-5s6 2 6 5" strokeLinecap="round"/>
                        </svg>
                        <input
                          type="text"
                          value={username}
                          id="login-id"
                          onChange={(e) => {
                            setUsername(e.target.value);
                            if (e.target.value.trim()) setErrUser(false);
                            // Cambiar lo escrito vuelve al paso 1 y borra el código/contraseña.
                            if (askSecret) { setAskSecret(false); setPassword(""); setError(null); }
                          }}
                          autoFocus
                          placeholder="NIC-00001"
                          autoComplete="username"
                          autoCapitalize="none"
                          spellCheck={false}
                          style={inputS(errUser)}
                        />
                      </div>
                      {errUser && (
                        <span style={{ display: "block", marginTop: "5px", fontSize: "12px", color: p.danger, fontWeight: 500 }}>
                          Escribí tu casillero o tu usuario.
                        </span>
                      )}
                    </div>

                    {/* Paso 2: código del casillero o contraseña del personal */}
                    {askSecret && (
                    <div style={{ marginBottom: ".875rem" }}>
                      <label htmlFor="login-secret" style={LABEL_S}>{isCasillero ? "Últimos 4 de tu teléfono" : "Contraseña"}</label>
                      <div style={{ position: "relative" }}>
                        <svg aria-hidden style={{ position: "absolute", left: "11px", top: "50%", transform: "translateY(-50%)", width: "14px", height: "14px", color: p.ink3, pointerEvents: "none" }} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <rect x="3" y="7.5" width="10" height="7" rx="1.5"/>
                          <path d="M5.5 7.5V5.5a2.5 2.5 0 0 1 5 0v2" strokeLinecap="round"/>
                        </svg>
                        <input
                          type={showPwd ? "text" : "password"}
                          value={password}
                          onChange={(e) => { setPassword(e.target.value); if (e.target.value) setErrPass(false); }}
                          id="login-secret"
                          autoFocus
                          placeholder={isCasillero ? "0000" : "••••••••"}
                          inputMode={isCasillero ? "numeric" : undefined}
                          maxLength={isCasillero ? 4 : undefined}
                          autoComplete={isCasillero ? "one-time-code" : "current-password"}
                          style={inputS(errPass, "10px 38px 10px 34px")}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((v) => !v)}
                          aria-label={showPwd ? "Ocultar contraseña" : "Mostrar contraseña"}
                          style={{
                            position: "absolute", right: "9px", top: "50%", transform: "translateY(-50%)",
                            background: "none", border: "none", cursor: "pointer", color: p.ink3,
                            padding: "4px", display: "flex", alignItems: "center", borderRadius: "3px",
                          }}
                        >
                          {showPwd ? (
                            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                              <path d="M2 2l12 12M6.5 6.6A2 2 0 0 0 9.4 9.4M4.1 4.2C2.6 5.1 1.4 6.5 1 8c1 3 3.8 5 7 5a7 7 0 0 0 3.9-1.2M7 3.1A7 7 0 0 1 8 3c3.2 0 6 2 7 5-.4 1.1-1 2.1-1.8 2.9" strokeLinecap="round"/>
                            </svg>
                          ) : (
                            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                              <path d="M1 8s2.5-4.5 7-4.5S15 8 15 8s-2.5 4.5-7 4.5S1 8 1 8z"/>
                              <circle cx="8" cy="8" r="2"/>
                            </svg>
                          )}
                        </button>
                      </div>
                      {errPass && (
                        <span style={{ display: "block", marginTop: "5px", fontSize: "12px", color: p.danger, fontWeight: 500 }}>
                          {isCasillero ? "Escribí los últimos 4 dígitos de tu teléfono." : "Escribí tu contraseña."}
                        </span>
                      )}
                    </div>
                    )}

                    {requiresChallenge && TURNSTILE_SITE_KEY && (
                      <div style={{ marginBottom: "1rem", display: "flex", justifyContent: "center" }}>
                        <TurnstileWidget
                          siteKey={TURNSTILE_SITE_KEY}
                          onToken={handleTurnstileToken}
                          theme={isDark ? "dark" : "light"}
                        />
                      </div>
                    )}
                    {error && errBox(error)}
                    {submitBtn("Entrar", "Autenticando…")}
                  </form>
                </>
              ) : (
                /* ── MFA step ─────────────────────────────────────── */
                <form onSubmit={handleMfa}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", paddingBottom: "1.25rem" }}>
                    <div style={{
                      width: "48px", height: "48px", borderRadius: "50%",
                      background: p.accentDim, display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      <svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke={p.accent} strokeWidth="1.5" aria-hidden>
                        <rect x="3" y="7" width="10" height="8" rx="1.5"/>
                        <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" strokeLinecap="round"/>
                        <circle cx="8" cy="11" r="1" fill={p.accent} stroke="none"/>
                      </svg>
                    </div>
                    <h2 style={{ fontSize: "16px", fontWeight: 600, color: p.ink, letterSpacing: "-0.02em" }}>
                      Verificación en dos pasos
                    </h2>
                    <p style={{ fontSize: "12px", color: p.ink2, textAlign: "center", maxWidth: "260px", lineHeight: 1.5 }}>
                      Ingresá el código de 6 dígitos de tu aplicación de autenticación.
                    </p>
                  </div>

                  <div style={{ marginBottom: "1rem" }}>
                    <label style={LABEL_S}>Código de verificación</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={10}
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      placeholder="000000"
                      required
                      style={{
                        width: "100%", background: p.surface, border: `1px solid ${p.border}`,
                        borderRadius: "5px", color: p.ink, fontFamily: "var(--font-mono), ui-monospace, monospace",
                        fontSize: "20px", padding: "10px 12px", outline: "none",
                        textAlign: "center", letterSpacing: "0.2em",
                      }}
                    />
                  </div>

                  {error && errBox(error)}
                  {submitBtn("Verificar código", "Verificando…")}

                  <button
                    type="button"
                    onClick={() => { setStep("credentials"); setMfaCode(""); setPending(""); setError(null); }}
                    style={{
                      display: "flex", width: "100%", alignItems: "center", justifyContent: "center",
                      gap: "6px", marginTop: "12px", background: "none", border: "none",
                      cursor: "pointer", fontSize: "12px", color: p.ink3,
                      fontFamily: "'Inter', system-ui, sans-serif",
                    }}
                  >
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                      <path d="M10 3L5 8l5 5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    Volver al inicio de sesión
                  </button>
                </form>
              )}
            </div>

          </div>

          <p style={{ marginTop: "1rem", fontSize: "12.5px", color: p.ink3OnBase, lineHeight: 1.5, textAlign: "center" }}>
            ¿Todavía no tenés casillero? Escribile a BM Cargo y te lo crean en el momento.
          </p>
        </main>

        {/* ── Corner BL: último acceso ──────────── */}
        <div className="hm-cr" style={{ position: "fixed", bottom: "1.5rem", left: "1.75rem", zIndex: 1, display: lastAcceso === "—" ? "none" : "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "11px", color: p.ink3OnBase }}>
            Último acceso
          </span>
          <span style={{ fontSize: "12px", fontWeight: 500, color: p.ink2OnBase }}>
            {lastAcceso}
          </span>
        </div>

        {/* ── Corner BR: status pill + copyright ──────────────────── */}
        <div className="hm-cr" style={{ position: "fixed", bottom: "1.5rem", right: "1.75rem", zIndex: 1, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "4px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "11px", color: p.successText }}>
            <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: p.success, flexShrink: 0 }} />
            Sistema en línea
          </span>
          <span style={{ fontSize: "11px", color: p.ink3OnBase, marginTop: "4px" }}>
            © 2026 BM Cargo
          </span>
        </div>
      </div>

      {/* ── Pantalla de carga / transición ───────────────────────── */}
      <div
        ref={ovRef}
        role="status"
        aria-label="Cargando el sistema"
        style={{
          position: "fixed", inset: 0, zIndex: 200,
          background: p.base,
          display: "none",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "0",
        }}
      >
        <div aria-hidden style={{
          position: "absolute", inset: 0, pointerEvents: "none",
          backgroundImage: dotTex,
          backgroundSize: "20px 20px", opacity: isDark ? 0.8 : 0.4,
        }} />
        <div aria-hidden style={{
          position: "absolute", inset: 0, pointerEvents: "none",
          backgroundImage: `linear-gradient(${p.border} 1px, transparent 1px), linear-gradient(90deg, ${p.border} 1px, transparent 1px)`,
          backgroundSize: "80px 80px", opacity: isDark ? 0.08 : 0.14,
        }} />

        {/* La avioneta de la marca; el punto recorre el agua */}
        <svg
          ref={svgRef}
          id="hm-ov-svg"
          width="96"
          height="96"
          viewBox="0 0 72 76"
          fill="none"
          aria-hidden
          style={{ marginBottom: "2.5rem" }}
        >
          <g transform="translate(0 2) scale(1.8)">
            <HarborMark size={40} ink={p.ink} wave={p.ink3OnBase} />
          </g>
          <circle
            ref={dotRef}
            id="hm-red-dot"
            cx="12" cy="54.5" r="3"
            fill={p.accent}
            style={{ transition: "cx 540ms cubic-bezier(0.4,0,0.2,1), cy 540ms cubic-bezier(0.4,0,0.2,1)" }}
          />
        </svg>

        {/* Texto de bienvenida */}
        <div style={{ textAlign: "center", position: "relative", zIndex: 1 }}>
          <p
            ref={nomRef}
            style={{
              fontSize: "11.5px",
              fontWeight: 500,
              letterSpacing: "0.02em",
              color: p.ink3OnBase,
              marginBottom: "8px",
              opacity: 0,
            }}
          />
          <p
            ref={sucRef}
            style={{
              fontFamily: "'Inter', system-ui, sans-serif",
              fontSize: "28px",
              fontWeight: 700,
              letterSpacing: "-0.03em",
              color: p.ink,
              opacity: 0,
              lineHeight: 1.1,
            }}
          />
        </div>

        {/* Barra de progreso */}
        <div style={{
          position: "absolute",
          bottom: 0, left: 0, right: 0,
          height: "2px",
          background: p.surface,
          overflow: "hidden",
        }}>
          <div
            ref={progRef}
            style={{
              height: "100%",
              width: "0%",
              background: `linear-gradient(90deg, ${p.accentLo}, ${p.accent})`,
              borderRadius: "0 2px 2px 0",
            }}
          />
        </div>
      </div>
    </>
  );
}
