"use client";

import { useEffect, useRef } from "react";

/* Misma paleta que login/page.tsx, en sus dos variantes — el splash se pinta
   ANTES de que AppLayout resuelva la sesión, así que no puede depender de las
   variables CSS del tema (esas cascadean sobre <html>, pero este componente
   necesita leer data-theme directamente para no perder un frame). */
const LIGHT = {
  base: "#EBEEF0",
  surface: "#E1E6EA",
  border: "#CBD3D9",
  ink: "#141A1F",
  ink3: "#5F6B75",
  accent: "#0E7490",
  accentLo: "#155E75",
  dots: "#C3CCD3",
} as const;

// Los valores dark salen del bloque [data-theme="dark"] de globals.css — NO inventes otros, tienen que
// coincidir exactamente con las variables del tema oscuro.
const DARK = {
  base: "#12171B",
  surface: "#192026",
  border: "#2B353D",
  ink: "#EEF2F5",
  ink3: "#8794A0",
  accent: "#0E7490",
  accentLo: "#155E75",
  dots: "#A3AEB8",
} as const;

const SPLASH_VARS = (p: Record<string, string>) =>
  Object.entries(p)
    .map(([k, v]) => `--splash-${k}:${v};`)
    .join(" ");

const NODES = [
  { cx: 36, cy: 12 },
  { cx: 66, cy: 64 },
  { cx:  6, cy: 64 },
];

/**
 * Pantalla de carga de HARBOR.
 * Misma estética que la animación de login: fondo grafito, triángulo con punto
 * petróleo recorriendo los vértices, barra de progreso indeterminada.
 * Se usa mientras el AppLayout verifica la sesión y renderiza el shell.
 *
 * La paleta sale de variables CSS por `[data-theme]` (aplicado por el script
 * pre-paint de layout.tsx): el servidor y el cliente pintan el mismo HTML, sin
 * discrepancia de hidratación ni flash claro en tema oscuro.
 */
export function HarborSplash() {
  const dotRef = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const dot = dotRef.current;
    if (!dot) return;

    let idx = 0;
    const id = setInterval(() => {
      idx = (idx + 1) % NODES.length;
      dot.setAttribute("cx", String(NODES[idx].cx));
      dot.setAttribute("cy", String(NODES[idx].cy));
    }, 700);

    return () => {
      clearInterval(id);
      // Limpia el color de fondo que el login puede haber inyectado
      // para cubrir frames intermedios en la transición.
      document.documentElement.style.backgroundColor = "";
      document.body.style.backgroundColor = "";
    };
  }, []);

  return (
    <div
      role="status"
      aria-label="Cargando el sistema"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 200,
        background: "var(--splash-base)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <style>{`
        :root { ${SPLASH_VARS(LIGHT)} }
        [data-theme="dark"] { ${SPLASH_VARS(DARK)} }
        @keyframes hmSplashSlide {
          0%   { transform: translateX(-100%); }
          100% { transform: translateX(260%); }
        }
      `}</style>

      {/* Textura de puntos */}
      <div
        aria-hidden
        style={{
          position: "absolute", inset: 0, pointerEvents: "none",
          backgroundImage: `radial-gradient(circle, var(--splash-dots) 1px, transparent 1px)`,
          backgroundSize: "20px 20px",
          opacity: 0.4,
        }}
      />
      {/* Textura de cuadrícula */}
      <div
        aria-hidden
        style={{
          position: "absolute", inset: 0, pointerEvents: "none",
          backgroundImage: `linear-gradient(var(--splash-border) 1px, transparent 1px), linear-gradient(90deg, var(--splash-border) 1px, transparent 1px)`,
          backgroundSize: "80px 80px",
          opacity: 0.14,
        }}
      />

      {/* Triángulo con punto rojo animado */}
      <svg
        width="96"
        height="96"
        viewBox="0 0 72 76"
        fill="none"
        aria-hidden
        style={{ position: "relative", zIndex: 1 }}
      >
        <line x1="36" y1="12" x2="66" y2="64" stroke="var(--splash-border)" strokeWidth="1.5" />
        <line x1="66" y1="64" x2="6"  y2="64" stroke="var(--splash-border)" strokeWidth="1.5" />
        <line x1="6"  y1="64" x2="36" y2="12" stroke="var(--splash-border)" strokeWidth="1.5" />
        <circle cx="36" cy="12" r="6" fill="var(--splash-ink)" />
        <circle cx="66" cy="64" r="5" fill="var(--splash-ink3)" />
        <circle cx="6"  cy="64" r="5" fill="var(--splash-ink3)" />
        <circle
          ref={dotRef}
          cx="36"
          cy="12"
          r="3"
          fill="var(--splash-accent)"
          style={{
            transition: "cx 540ms cubic-bezier(0.4,0,0.2,1), cy 540ms cubic-bezier(0.4,0,0.2,1)",
          }}
        />
      </svg>

      {/* Barra de progreso indeterminada */}
      <div
        style={{
          position: "absolute",
          bottom: 0, left: 0, right: 0,
          height: "2px",
          background: "var(--splash-surface)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: "38%",
            background: `linear-gradient(90deg, var(--splash-accentLo), var(--splash-accent))`,
            borderRadius: "0 2px 2px 0",
            animation: "hmSplashSlide 1.4s cubic-bezier(0.4,0,0.2,1) infinite",
          }}
        />
      </div>
    </div>
  );
}
