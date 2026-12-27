"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { Check, Palette } from "lucide-react";
import { Button } from "@/src/components/ui";
import { useCrmTheme, useThemeBoot } from "@/src/context/CrmThemeContext";
import { canManageTeam, type RoleName } from "@/src/lib/permissions";

/** La empresa fija su tema y gana al personal: se dice, y quien la administra puede quitarlo aquí mismo. */
function OrgThemeNotice({ themeLabel }: { themeLabel: string }) {
  const { data: session } = useSession();
  const canUnlock = canManageTeam((session as { role?: RoleName | null } | null)?.role);
  const orgName = useThemeBoot().org?.name ?? "Esta empresa";
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unlock = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/organizations/brand", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themeId: null }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "No se pudo quitar el tema de la empresa.");
      // Recarga completa: el tema activo sale del servidor.
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo quitar el tema de la empresa.");
      setSaving(false);
    }
  };

  return (
    <div className="mt-5 flex flex-col items-start gap-3 rounded-surface border border-line bg-nav-hover p-4">
      <p className="max-w-[68ch] text-sm text-text-primary">
        <span className="font-semibold">{orgName} usa el tema «{themeLabel}» para todo el equipo.</span>{" "}
        {canUnlock
          ? "Quítalo para que cada persona elija el suyo."
          : "Para elegir el tuyo, pide a quien administra la empresa que lo quite en Ajustes → General."}
      </p>
      {canUnlock && (
        <Button type="button" variant="primary" onClick={unlock} disabled={saving}>
          {saving ? "Quitando…" : "Quitar el tema de la empresa"}
        </Button>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}

export default function ThemeSelector() {
  const { lockedByOrg, themeId, theme, themes, saveStatus, message, selectTheme } = useCrmTheme();
  const statusMessage = saveStatus === "loading" ? "Cargando tu tema…" : message;

  return (
    <section aria-labelledby="appearance-heading">
      <div className="flex items-start gap-3">
        <span
          className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-nav-active text-action-ink"
          aria-hidden="true"
        >
          <Palette size={18} />
        </span>
        <div>
          <h2 id="appearance-heading" className="text-lg font-bold text-text-primary">Apariencia</h2>
          <p className="mt-1 max-w-[68ch] text-sm text-text-secondary">
            Elige una paleta clara para tu espacio de trabajo. Se aplicará al instante y quedará vinculada a tu cuenta.
          </p>
        </div>
      </div>

      {lockedByOrg && <OrgThemeNotice themeLabel={theme.label} />}

      <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {themes.map((themeOption) => {
          const selected = themeOption.id === themeId;
          const { tokens } = themeOption;

          return (
            <button
              key={themeOption.id}
              type="button"
              aria-pressed={selected}
              disabled={lockedByOrg}
              onClick={() => selectTheme(themeOption.id)}
              className={`group min-h-44 rounded-surface border p-3 text-left transition-colors duration-200 motion-reduce:transition-none disabled:cursor-not-allowed ${
                selected
                  ? "border-action-ink bg-nav-hover"
                  : "border-border-subtle bg-surface-elevated enabled:hover:border-action-ink/45 enabled:hover:bg-nav-hover disabled:opacity-50"
              }`}
            >
              <span
                className="block overflow-hidden rounded-control border"
                style={{ backgroundColor: tokens.surfaceApp, borderColor: tokens.borderSubtle }}
                aria-hidden="true"
              >
                <span className="flex h-20">
                  <span className="w-[29%] p-2" style={{ backgroundColor: tokens.surfaceSidebar }}>
                    <span className="block h-2 w-8 rounded-sm" style={{ backgroundColor: tokens.textPrimary }} />
                    <span className="mt-2 block h-2 w-full rounded-sm" style={{ backgroundColor: tokens.navActive }} />
                    <span className="mt-1.5 block h-2 w-4/5 rounded-sm" style={{ backgroundColor: tokens.navHover }} />
                  </span>
                  <span className="flex-1 p-2.5">
                    <span
                      aria-hidden="true"
                      className="block h-full rounded-md border p-2"
                      style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderSubtle }}
                    >
                      <span className="block h-2 w-3/5 rounded-sm" style={{ backgroundColor: tokens.textPrimary }} />
                      <span className="mt-2 block h-2 w-4/5 rounded-sm" style={{ backgroundColor: tokens.borderSubtle }} />
                      <span
                        className="mt-3 inline-flex h-5 items-center rounded px-2 text-xs font-bold"
                        style={{ backgroundColor: tokens.actionPrimary, color: tokens.actionPrimaryForeground }}
                      >
                        Acción
                      </span>
                    </span>
                  </span>
                </span>
              </span>

              <span className="mt-3 flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-text-primary">{themeOption.label}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-text-secondary">{themeOption.description}</span>
                </span>
                <span
                  className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    selected
                      ? "border-action-ink bg-action-primary text-action-primary-foreground"
                      : "border-border-subtle bg-surface-elevated text-transparent"
                  }`}
                  aria-hidden="true"
                >
                  <Check size={13} strokeWidth={3} />
                </span>
              </span>

              <span className="mt-3 flex gap-1.5" aria-hidden="true">
                {themeOption.swatches.map((color, index) => (
                  <span
                    key={`${themeOption.id}-${color}-${index}`}
                    className="h-4 flex-1 rounded-sm border border-black/10"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <p
        className={`mt-3 min-h-5 text-xs ${saveStatus === "error" ? "text-red-600" : "text-text-secondary"}`}
        role="status"
        aria-live="polite"
      >
        {statusMessage}
      </p>
    </section>
  );
}
