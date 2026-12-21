import "./globals.css";
import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { DM_Mono, Fraunces, Inter } from "next/font/google";
import { headers } from "next/headers";
import { ToastContainer } from "@/components/ui/toast";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

// Serif humanista para los titulares: le da a HARBOR una voz hecha a mano.
// Los datos siguen en Inter (cifras tabulares, identificadores sin ambigüedad).
const fraunces = Fraunces({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
  axes: ["SOFT", "opsz"],
});

// Monoespaciada solo para lo que se dicta y se teclea: casilleros, trackings, AWB.
const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "HARBOR",
  description: "Sistema de courier y carga aérea y marítima de BM CARGO — casillero, consolidación, aduana y entrega.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2EEE6" },
    { media: "(prefers-color-scheme: dark)", color: "#191714" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Nonce por request generado en middleware.ts — los scripts inline propios
  // lo necesitan para pasar la CSP sin 'unsafe-inline' en producción.
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html lang="es" className={`${inter.variable} ${fraunces.variable} ${dmMono.variable}`} suppressHydrationWarning>
      <body className="min-h-screen" suppressHydrationWarning>
        {/* Runs before first paint to avoid FOUC on theme reload. Prefers the
            per-user key (harbor-theme-<userId>) over the shared global key —
            on a shared terminal the global key still carries the PREVIOUS
            user's theme until applyUserTheme runs (after the splash), so
            reading it first would flash the wrong theme for the new user.
            Default is 'light' (PASO 8 B.1): the operating scene is high
            ambient light — Miami warehouse under fluorescents, Managua counter
            with the door open — so the OS 'prefers-color-scheme: dark' hint is
            NOT honoured here. Dark is opt-in via the toggle. */}
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var u=localStorage.getItem('harbor-theme-user');var t=u&&localStorage.getItem('harbor-theme-'+u);if(!t)t=localStorage.getItem('harbor-theme');if(t!=='dark'&&t!=='light')t='light';var d=document.documentElement;d.dataset.theme=t;d.style.colorScheme=t;}catch(e){}})();`,
          }}
        />
        {/* Register service worker for offline POS support.
            updateViaCache:"none" — el navegador NUNCA debe servir sw.js desde
            su propio caché HTTP al chequear si hay una versión nueva; sin
            esto, un despliegue nuevo podía tardar mucho (o nunca, en una
            sesión larga) en detectarse, dejando clientes viendo la app vieja
            aunque el servidor ya tuviera el código nuevo. */}
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            // En `next dev` los chunks no llevan hash (page.js): el cache-first del SW
            // serviría código viejo para siempre. Solo producción lo registra; en dev se quita.
            __html:
              process.env.NODE_ENV === "production"
                ? `if('serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(function(reg){reg.update();}).catch(function(){});}`
                : `if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(function(rs){rs.forEach(function(r){r.unregister();});});if(window.caches){caches.keys().then(function(ks){ks.forEach(function(k){caches.delete(k);});});}}`,
          }}
        />
        {children}
        <ToastContainer />
      </body>
    </html>
  );
}
