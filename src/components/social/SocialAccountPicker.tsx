"use client";

import { useEffect, useRef, useState } from "react";
import { useDialog } from "@/src/components/ui";
import { initialPick, pickCount, pickSelections, type PickChoice } from "@/src/lib/social/ui-rules";
import { NetworkIcon } from "./NetworkIcon";
import { SocialErrorNotice } from "./SocialErrorNotice";
import { api, toUiError, type UiError } from "./social-api";

type State = "free" | "here" | "elsewhere";
type Page = { pageId: string; name: string; facebook: State; facebookClientName?: string; instagram: { id: string; username: string; state: State; clientName?: string } | null };
type Props = { clientName: string; onClose: () => void; onDone: (message: string) => void };

/** Paso de elección tras volver de Meta: la persona marca qué páginas de Facebook y qué cuentas de Instagram son de este cliente. */
export function SocialAccountPicker({ clientName, onClose, onDone }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, true, onClose);
  const [pages, setPages] = useState<Page[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [picked, setPicked] = useState<PickChoice>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<UiError | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const r = await api<{ pages?: Page[]; truncated?: boolean }>("/api/social/connect/meta/pages");
      if (!live) return;
      if (r.ok) {
        const list = r.data.pages ?? [];
        setPages(list);
        setTruncated(!!r.data.truncated);
        setPicked(initialPick(list));
      } else {
        setPages([]);
        setError(toUiError("No se pudieron leer tus páginas", r));
      }
    })();
    return () => { live = false; };
  }, []);

  const count = pages ? pickCount(pages, picked) : 0;
  const toggle = (pageId: string, net: "facebook" | "instagram") =>
    setPicked((p) => ({ ...p, [pageId]: { facebook: p[pageId]?.facebook ?? false, instagram: p[pageId]?.instagram ?? false, [net]: !p[pageId]?.[net] } }));

  async function save() {
    if (!pages) return;
    setBusy(true);
    setError(null);
    const r = await api<{ connected?: number; elsewhere?: number }>("/api/social/connect/meta/pages", { method: "POST", body: JSON.stringify({ pages: pickSelections(pages, picked) }) });
    setBusy(false);
    if (!r.ok) return setError(toUiError("No se pudieron conectar las cuentas", r));
    const n = r.data.connected ?? 0;
    const e = r.data.elsewhere ?? 0;
    onDone(`${n === 1 ? "1 cuenta conectada" : `${n} cuentas conectadas`} a ${clientName}.${e > 0 ? ` ${e} ya estaba${e === 1 ? "" : "n"} en otro cliente y no se movió.` : ""}`);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-obsidian/35 sm:items-center sm:p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="pick-title" className="flex max-h-full w-full flex-col overflow-hidden rounded-t-surface bg-surface-elevated sm:max-w-lg sm:rounded-surface">
        <div className="border-b border-line p-5">
          <h2 id="pick-title" className="text-base font-semibold text-text-primary">Elige las cuentas de {clientName}</h2>
          <p className="mt-1 text-sm text-text-secondary-strong">Marca qué página de Facebook y qué cuenta de Instagram usa este cliente. Solo se conecta lo que marques.</p>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {pages === null && <p className="text-sm text-text-secondary-strong" role="status">Leyendo tus páginas en Meta…</p>}
          {pages && pages.length === 0 && !error && <p className="text-sm text-text-secondary-strong">Meta no devolvió páginas. Vuelve a conectar y marca las páginas que quieres usar.</p>}
          <ul className="space-y-3">
            {(pages ?? []).map((p) => (
              <li key={p.pageId} className="rounded-control border border-line p-3">
                <p className="truncate text-sm font-semibold text-text-primary">{p.name}</p>
                <div className="mt-2 space-y-1.5">
                  <Row network="FACEBOOK" label="Página de Facebook" state={p.facebook} clientName={p.facebookClientName} checked={!!picked[p.pageId]?.facebook} onToggle={() => toggle(p.pageId, "facebook")} />
                  {p.instagram ? (
                    <Row network="INSTAGRAM" label={`@${p.instagram.username.replace(/^@/, "")}`} state={p.instagram.state} clientName={p.instagram.clientName} checked={!!picked[p.pageId]?.instagram} onToggle={() => toggle(p.pageId, "instagram")} />
                  ) : (
                    <p className="pl-1 text-xs text-text-secondary-strong">Esta página no tiene una cuenta de Instagram profesional vinculada.</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {truncated && <p className="mt-3 text-xs text-text-secondary-strong">Tienes más páginas de las que se muestran. Se listan las primeras 250.</p>}
          <p className="mt-3 text-xs text-text-secondary-strong">¿No ves una página? En la ventana de Meta no la marcaste. Pulsa «Conectar cuenta» otra vez y selecciónala allí.</p>
          {error && <div className="mt-3"><SocialErrorNotice error={error} /></div>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line p-4">
          <button type="button" onClick={onClose} className="crm-btn-ghost">Cancelar</button>
          <button type="button" disabled={busy || count === 0} onClick={() => void save()} className="crm-btn-primary disabled:cursor-not-allowed disabled:opacity-40">
            {busy ? "Conectando…" : count === 0 ? "Conectar" : `Conectar ${count} ${count === 1 ? "cuenta" : "cuentas"}`}
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({ network, label, state, clientName, checked, onToggle }: { network: string; label: string; state: State; clientName?: string; checked: boolean; onToggle: () => void }) {
  const locked = state === "elsewhere";
  return (
    <label className={`flex min-h-10 items-center gap-2.5 rounded-control px-1 ${locked ? "opacity-60" : "cursor-pointer hover:bg-nav-hover"}`}>
      <input type="checkbox" className="size-4 shrink-0" checked={checked && !locked} disabled={locked} onChange={onToggle} />
      <NetworkIcon network={network} size={22} />
      <span className="min-w-0 flex-1 truncate text-sm text-text-primary">{label}</span>
      {state === "here" && <span className="text-xs text-success">Ya conectada</span>}
      {locked && <span className="text-xs text-text-secondary-strong">Está en {clientName ?? "otro cliente"}</span>}
    </label>
  );
}
