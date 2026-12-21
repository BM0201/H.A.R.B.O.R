import type { ReactNode } from "react";
import { AlertTriangle, Info } from "lucide-react";

/**
 * Aviso que ocupa la pantalla cuando no hay nada que mostrar porque algo falta
 * (sin sucursal asignada, sesión caída, permiso que no alcanza). Dice qué pasó
 * y qué hacer; una línea roja suelta no hacía ni lo uno ni lo otro.
 */
export function ScreenNotice({
  title,
  description,
  tone = "info",
  action,
}: {
  title: string;
  description?: string;
  tone?: "info" | "warning";
  action?: ReactNode;
}) {
  const Icon = tone === "warning" ? AlertTriangle : Info;
  const color = tone === "warning" ? "var(--color-warning-600)" : "var(--color-text-muted)";
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] px-6 py-12 text-center">
      <Icon className="h-6 w-6" style={{ color }} aria-hidden />
      <h2 className="text-[1.0625rem] font-semibold text-[var(--color-text)]">{title}</h2>
      {description && (
        <p className="max-w-sm text-sm leading-relaxed text-[var(--color-text-muted)]">{description}</p>
      )}
      {action}
    </div>
  );
}
