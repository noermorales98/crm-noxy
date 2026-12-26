"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader, Skeleton, useDialog } from "@/src/components/ui";
import { calendarWindow, canDisconnect, connectNotice, needsPolling, reconnectNeeded, usageTone } from "@/src/lib/social/ui-rules";
import { SocialAccountPicker } from "./SocialAccountPicker";
import { SocialAccounts } from "./SocialAccounts";
import { SocialCalendar } from "./SocialCalendar";
import { SocialComposer } from "./SocialComposer";
import { SocialPostDialog } from "./SocialPostDialog";
import { useNow } from "./useNow";
import { SocialErrorNotice } from "./SocialErrorNotice";
import { api, formatBytes, toUiError, type SocialAccount, type SocialPost, type UiError, type Usage } from "./social-api";
import { ShortLabel } from "@/src/components/ui/ShortLabel";

type Props = { role: string | null; clients: { id: string; name: string }[] };

const cancunKey = (d: Date) => new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 10);

export default function SocialHubView({ role, clients }: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const fromUrl = params.get("cliente");
  const [clientId, setClientId] = useState(clients.find((c) => c.id === fromUrl)?.id ?? clients[0]?.id ?? "");
  const [loaded, setLoaded] = useState<{ clientId: string; accounts: SocialAccount[] } | null>(null);
  const accounts = loaded && loaded.clientId === clientId ? loaded.accounts : null;
  const [usage, setUsage] = useState<Usage | null>(null);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [loadedKey, setLoadedKey] = useState("");
  const now = useNow(60_000);
  const [ym, setYm] = useState(() => { const d = new Date(Date.now() - 5 * 3600_000); return { year: d.getUTCFullYear(), month: d.getUTCMonth() }; });
  const [composer, setComposer] = useState(false);
  const [day, setDay] = useState<{ key: string; ids: string[] } | null>(null);
  const [toDisconnect, setToDisconnect] = useState<SocialAccount | null>(null);
  const [notice, setNotice] = useState<string | null>(fromUrl && params.get("conectado") ? "Cuenta conectada." : null);
  const [error, setError] = useState<UiError | null>(null);
  const [picking, setPicking] = useState(params.get("elegir") === "1" && !!fromUrl);
  const [urlError] = useState(() => connectNotice(params));
  const seq = useRef(0);

  const loadAccounts = useCallback(async (id: string) => {
    const r = await api<{ accounts?: SocialAccount[] }>(`/api/social/accounts?clientId=${encodeURIComponent(id)}`);
    if (r.ok) setLoaded({ clientId: id, accounts: r.data.accounts ?? [] });
    else setError(toUiError("No se pudieron leer las cuentas", r));
  }, []);
  const loadUsage = useCallback(async () => {
    const r = await api<Usage>("/api/social/usage");
    if (r.ok) setUsage(r.data); // abrir la pantalla también dispara la limpieza perezosa de subidas abandonadas
  }, []);
  const loadPosts = useCallback(async (id: string, year: number, month: number) => {
    const my = ++seq.current;
    const w = calendarWindow(year, month);
    const r = await api<{ posts?: SocialPost[]; truncated?: boolean }>(`/api/social/posts?clientId=${encodeURIComponent(id)}&from=${encodeURIComponent(w.from)}&to=${encodeURIComponent(w.to)}`);
    if (my !== seq.current) return; // llegó una respuesta de un mes o cliente anterior
    if (r.ok) {
      setLoadedKey(`${id}|${year}|${month}`);
      setPosts(r.data.posts ?? []);
      setTruncated(!!r.data.truncated);
    } else setError(toUiError("No se pudieron leer las publicaciones", r));
  }, []);

  // Las tres cargas guardan su resultado después de un `await` (nunca de forma síncrona en el efecto).
  /* eslint-disable react-hooks/set-state-in-effect -- carga de datos al abrir o al cambiar de cliente o mes */
  useEffect(() => { void loadUsage(); }, [loadUsage]);
  useEffect(() => {
    if (clientId) void loadAccounts(clientId);
  }, [clientId, loadAccounts]);
  useEffect(() => {
    if (clientId) void loadPosts(clientId, ym.year, ym.month);
  }, [clientId, ym, loadPosts]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Mientras algo se procesa o espera un reintento, la pantalla se actualiza sola cada 30 s.
  const polling = needsPolling(posts);
  useEffect(() => {
    if (!polling || !clientId) return;
    const t = setInterval(() => { void loadPosts(clientId, ym.year, ym.month); }, 30_000);
    return () => clearInterval(t);
  }, [polling, clientId, ym, loadPosts]);

  const refresh = () => {
    void loadUsage();
    if (clientId) {
      void loadAccounts(clientId);
      void loadPosts(clientId, ym.year, ym.month);
    }
  };
  const pickClient = (id: string) => {
    setClientId(id);
    router.replace(`/contenido/social?cliente=${encodeURIComponent(id)}`);
  };
  const moveMonth = (delta: number) => setYm(({ year, month }) => { const d = new Date(Date.UTC(year, month + delta, 1)); return { year: d.getUTCFullYear(), month: d.getUTCMonth() }; });

  const loading = loadedKey !== `${clientId}|${ym.year}|${ym.month}`;
  const connected = (accounts ?? []).filter((a) => a.status === "CONNECTED").length;
  const tone = usage ? usageTone(usage.percent) : "ok";

  if (clients.length === 0) {
    return (
      <div className="px-4 py-6 sm:px-8">
        <PageHeader title="Redes sociales" subtitle="Publica en Instagram y Facebook de tus clientes." />
        <EmptyState title="Aún no hay clientes de contenido" body="Crea un cliente en Contenido e IA › Clientes y conecta sus cuentas aquí." />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <PageHeader
        title="Redes sociales"
        subtitle="Publica imágenes, carruseles, Reels e historias en Instagram y Facebook de tus clientes."
        actions={
          <button type="button" disabled={connected === 0} onClick={() => setComposer(true)} className="crm-btn-primary gap-1.5 disabled:cursor-not-allowed disabled:opacity-40">
            <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
            <ShortLabel verb="Nueva" noun="publicación" />
          </button>
        }
      />

      {urlError && <p role="alert" className="mb-3 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{urlError.text}</p>}
      {notice && <p role="status" className="mb-3 rounded-control bg-success-soft px-3 py-2 text-sm text-success">{notice}</p>}
      {error && <div className="mb-3"><SocialErrorNotice error={error} /></div>}
      {accounts !== null && reconnectNeeded(accounts).length > 0 && (
        <div role="alert" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control bg-warning-soft px-3 py-2.5 text-sm text-text-primary">
          <span className="min-w-0 flex-1">
            {reconnectNeeded(accounts).length === 1 ? `La cuenta ${reconnectNeeded(accounts)[0].name} perdió el acceso.` : `${reconnectNeeded(accounts).length} cuentas perdieron el acceso.`} Mientras tanto no se puede publicar en {reconnectNeeded(accounts).length === 1 ? "ella" : "ellas"}.
          </span>
          <a href={`/api/social/connect/meta?clientId=${encodeURIComponent(clientId)}`} className="crm-btn-ghost min-h-11! lg:min-h-10! px-3!">Reconectar</a>
        </div>
      )}

      {/* Cliente y sus cuentas en una sola pieza. Móvil: el cliente arriba a lo ancho y las cuentas en una fila que se desliza. */}
      <section aria-label="Cliente y cuentas" className="flex flex-col gap-3 rounded-surface border border-line bg-surface-elevated p-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:p-4">
        <label className="sr-only" htmlFor="social-client">Cliente de contenido</label>
        <select id="social-client" value={clientId} onChange={(e) => pickClient(e.target.value)} className="crm-input w-full sm:w-auto sm:min-w-44 sm:max-w-64">
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {accounts === null ? <Skeleton shape="rows" count={1} label="Cargando cuentas" /> : <SocialAccounts accounts={accounts} clientId={clientId} canDisconnect={canDisconnect(role)} onDisconnect={setToDisconnect} />}
        {usage && (
          <div className={`flex items-center gap-2.5 text-xs tabular-nums sm:ml-auto ${tone === "danger" || tone === "high" ? "text-danger" : "text-text-secondary-strong"}`} title="Espacio de archivos">
            <span>{formatBytes(usage.used)} de {formatBytes(usage.max)}</span>
            <span role="progressbar" aria-label={`Espacio usado: ${Math.round(usage.percent)} %`} aria-valuenow={Math.round(usage.percent)} aria-valuemin={0} aria-valuemax={100} className="h-1 w-24 overflow-hidden rounded-full bg-line">
              <span className={`block h-full ${tone === "danger" || tone === "high" ? "bg-danger" : tone === "warn" ? "bg-warning" : "bg-action-primary"}`} style={{ width: `${Math.min(100, usage.percent)}%` }} />
            </span>
          </div>
        )}
      </section>

      {accounts !== null && accounts.length === 0 && (
        <div className="mt-6"><EmptyState title="Este cliente no tiene cuentas conectadas" body="Conecta una cuenta de Meta con «Conectar cuenta» para empezar a publicar." /></div>
      )}

      <div className="mt-6">
        <SocialCalendar year={ym.year} month={ym.month} posts={posts} truncated={truncated} loading={loading} todayKey={cancunKey(now)} onMonth={moveMonth} onPick={(key, list) => setDay({ key, ids: list.map((p) => p.id) })} />
      </div>

      {picking && (
        <SocialAccountPicker
          clientName={clients.find((c) => c.id === clientId)?.name ?? "este cliente"}
          onClose={() => { setPicking(false); router.replace(`/contenido/social?cliente=${encodeURIComponent(clientId)}`); }}
          onDone={(m) => { setPicking(false); setNotice(m); router.replace(`/contenido/social?cliente=${encodeURIComponent(clientId)}`); refresh(); }}
        />
      )}
      {composer && accounts && (
        <SocialComposer clientId={clientId} accounts={accounts} onClose={() => setComposer(false)} onDone={(m) => { setComposer(false); setNotice(m); refresh(); }} />
      )}
      {day && <SocialPostDialog dayKey={day.key} clientId={clientId} posts={posts.filter((p) => day.ids.includes(p.id))} onClose={() => setDay(null)} onChanged={() => { setDay(null); refresh(); }} />}
      {toDisconnect && (
        <DisconnectDialog
          account={toDisconnect}
          onClose={() => setToDisconnect(null)}
          onDone={() => { setToDisconnect(null); setNotice("Cuenta desconectada y datos borrados."); refresh(); }}
        />
      )}
    </div>
  );
}

function DisconnectDialog({ account, onClose, onDone }: { account: SocialAccount; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, true, onClose);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<UiError | null>(null);
  async function go() {
    setBusy(true);
    const r = await api(`/api/social/accounts/${account.id}`, { method: "DELETE" });
    setBusy(false);
    if (r.ok) onDone();
    else setError(toUiError("No se pudo desconectar", r));
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-obsidian/35 p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="disc-title" className="w-full max-w-md rounded-surface bg-surface-elevated p-5">
        <h2 id="disc-title" className="text-base font-semibold text-text-primary">¿Desconectar {account.name} y borrar sus datos?</h2>
        <p className="mt-2 text-sm text-text-secondary-strong">Se borran el acceso guardado, sus publicaciones en el CRM y los archivos que aún estén guardados. Lo ya publicado en la red no se toca. No se puede deshacer.</p>
        {error && <div className="mt-3"><SocialErrorNotice error={error} /></div>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="crm-btn-ghost">Cancelar</button>
          <button type="button" disabled={busy} onClick={() => void go()} className="inline-flex min-h-10 items-center justify-center rounded-control bg-danger px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Borrando…" : "Desconectar y borrar"}</button>
        </div>
      </div>
    </div>
  );
}
