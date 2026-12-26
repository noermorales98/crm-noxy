"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, Link01Icon, LinkSquare02Icon, RefreshIcon, Share08Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import type { KbShareRole } from "@prisma/client";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { Button, ErrorState, Skeleton, buttonClass } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { kbRequest } from "@/src/lib/kb-client";
import { DEFAULT_SHARE_ICON_BG, SHARE_FAVICON_ICONS, iconStrokeForBackground, shareFaviconIcon } from "@/src/lib/share-favicon";

type ShareData = { id: string; token: string; role: KbShareRole; isEnabled: boolean; includeChildren: boolean };
type ShareResponse = { share: ShareData | null; publicTitle: string | null; shareTags: string | null; shareIcon: string | null; shareIconBg: string | null };

/** Lo que la página ya sabe al abrirse, sin otra petición. */
export type KbShareSummary = {
  isShared: boolean;
  /** Carpeta que la contiene y cuyo enlace también la enseña. */
  sharedBy: { id: string; title: string } | null;
  /** Proyecto público que la enseña, ella o una carpeta que la contiene. */
  publicProject: string | null;
  /** La carpeta por la que se ve en ese proyecto; `null` si es ella misma. */
  publicProjectFolder: string | null;
};

const ROLES: Array<{ value: KbShareRole; label: string; desc: string }> = [
  { value: "READER", label: "Lector", desc: "Solo puede leer." },
  { value: "COMMENTATOR", label: "Comentarista", desc: "Lee y deja sugerencias. Tú decides si se aplican." },
  { value: "EDITOR", label: "Editor", desc: "Puede cambiar el texto sin iniciar sesión." },
];

type Props = {
  pageId: string;
  isFolder: boolean;
  summary: KbShareSummary;
  onChange: (shared: { isShared: boolean; sharesChildren: boolean }) => void;
};

export default function KbSharePanel({ pageId, isFolder, summary, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const shared = summary.isShared || Boolean(summary.sharedBy || summary.publicProject);
  const label = shared ? "Compartido" : "Compartir";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={shared ? "Compartido con un enlace. Ver opciones" : "Compartir"}
        title={shared ? "Quien tenga el enlace puede abrirla" : "Compartir"}
        className={`relative flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-control px-2 text-sm font-medium outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus lg:h-10 ${
          shared ? "text-success" : "text-text-secondary-strong hover:text-text-primary"
        }`}
      >
        <HugeiconsIcon icon={shared ? Link01Icon : Share08Icon} size={17} aria-hidden="true" />
        <span className="max-sm:hidden">{label}</span>
        {shared && <span aria-hidden="true" className="absolute right-2 top-2.5 size-2 rounded-full bg-success sm:hidden" />}
      </button>
      {open && <ShareDialog pageId={pageId} isFolder={isFolder} sharedBy={summary.sharedBy} publicProject={summary.publicProject} publicProjectFolder={summary.publicProjectFolder} onChange={onChange} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareDialog({ pageId, isFolder, sharedBy, publicProject, publicProjectFolder, onChange, onClose }: Omit<Props, "summary"> & Pick<KbShareSummary, "sharedBy" | "publicProject" | "publicProjectFolder"> & { onClose: () => void }) {
  const id = useId();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const [data, setData] = useState<ShareResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<KbShareRole>("READER");
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const result = await kbRequest<ShareResponse>(`/api/kb/${pageId}/share`, "No se pudo leer el enlace");
    if (result.ok) setData(result.data);
    setFailed(!result.ok);
  }, [pageId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void load();
    return () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, [load]);

  const share = data?.share?.isEnabled ? data.share : null;
  const url = share ? `${window.location.origin}/docs/s/${share.token}` : "";

  const send = async (method: "POST" | "PATCH", body: Record<string, unknown>, fallback: string, done?: string): Promise<boolean> => {
    setBusy(true);
    const result = await kbRequest<ShareData>(`/api/kb/${pageId}/share`, fallback, { method, body });
    setBusy(false);
    if (!result.ok) {
      addToast(result.error, "error");
      return false;
    }
    setData((prev) => (prev ? { ...prev, share: result.data } : prev));
    onChange({ isShared: result.data.isEnabled, sharesChildren: result.data.isEnabled && result.data.includeChildren });
    if (done) addToast(done, "success");
    return true;
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast("No se copió. Selecciona el enlace y cópialo a mano", "error");
    }
  };

  const regenerate = async () => {
    const ok = await confirm({
      title: "Cambiar el enlace",
      description: "El enlace actual dejará de funcionar para todas las personas que lo tengan. Tendrás que enviarles el nuevo.",
      confirmText: "Cambiar enlace",
      variant: "danger",
    });
    if (ok) await send("PATCH", { regenerateToken: true }, "No se cambió el enlace", "Enlace nuevo listo para copiar");
  };
  const disable = async () => {
    const ok = await confirm({
      title: "Dejar de compartir",
      description: `Nadie podrá abrir ${isFolder ? "esta carpeta" : "esta página"} con el enlace. El contenido no se borra.`,
      confirmText: "Dejar de compartir",
      variant: "danger",
    });
    if (ok) await send("PATCH", { isEnabled: false }, "No se desactivó el enlace", "Ya no se comparte");
  };

  const roleFields = (value: KbShareRole, onPick: (role: KbShareRole) => void) => (
    <fieldset disabled={busy}>
      <legend className="mb-1.5 text-sm font-medium">Qué puede hacer quien lo abra</legend>
      <div className="divide-y divide-line rounded-control border border-line">
        {ROLES.map((option) => (
          <label key={option.value} className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-nav-hover">
            <input type="radio" name={`${id}-role`} checked={value === option.value} onChange={() => onPick(option.value)} className="mt-0.5 size-4 min-h-0! min-w-0! shrink-0 accent-[var(--color-action-ink)]" />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{option.label}</span>
              <span className="block text-xs text-text-secondary">{option.desc}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <KbDialog
      open
      onClose={onClose}
      placement="corner"
      title={isFolder ? "Compartir carpeta" : "Compartir página"}
      description={share ? `Quien tenga el enlace puede abrir ${isFolder ? "la carpeta y todo lo que contiene" : "la página"}.` : `Crea un enlace para que alguien de fuera abra ${isFolder ? "la carpeta y todo lo que contiene" : "esta página"}.`}
    >
      {failed ? (
        <ErrorState title="No se pudo leer el enlace" onRetry={() => void load()} />
      ) : !data ? (
        <Skeleton shape="rows" count={3} label="Leyendo el enlace" />
      ) : (
        <div className="flex flex-col gap-5">
          {sharedBy && (
            <p className="rounded-control bg-surface-sidebar px-3 py-2 text-sm">
              Ya se puede abrir con el enlace de la carpeta «{sharedBy.title || "Sin título"}». Para quitarlo, cambia el enlace de esa carpeta.
            </p>
          )}
          {publicProject && (
            <p className="rounded-control bg-surface-sidebar px-3 py-2 text-sm">
              Ya se puede abrir desde el proyecto público «{publicProject}»{publicProjectFolder === null ? ". Para quitarlo, sácala del proyecto." : `, porque está dentro de «${publicProjectFolder || "Sin título"}». Para quitarlo, muévela a otro sitio o saca esa carpeta del proyecto.`}
            </p>
          )}
          {!share ? (
            <>
              {roleFields(role, setRole)}
              <Button loading={busy} onClick={() => void send("POST", { role, includeChildren: isFolder }, "No se creó el enlace", "Enlace listo para copiar")}>Crear enlace</Button>
            </>
          ) : (
            <>
              <div>
                <label htmlFor={`${id}-url`} className="mb-1.5 block text-sm font-medium">Enlace</label>
                <div className="flex gap-2">
                  <input id={`${id}-url`} readOnly value={url} onFocus={(event) => event.target.select()} className="crm-input min-w-0 flex-1 truncate" />
                  <Button onClick={() => void copy()} className="shrink-0">
                    <HugeiconsIcon icon={copied ? Tick02Icon : Copy01Icon} size={16} aria-hidden="true" />
                    <span role="status">{copied ? "Copiado" : "Copiar"}</span>
                  </Button>
                </div>
                <a href={url} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline underline-offset-2 lg:min-h-8">
                  <HugeiconsIcon icon={LinkSquare02Icon} size={15} aria-hidden="true" /> Ver como la verán
                </a>
              </div>
              {roleFields(share.role, (next) => void send("PATCH", { role: next }, "No se cambió el permiso", "Permiso actualizado"))}
              <ShareLook data={data} isFolder={isFolder} busy={busy} onSave={(patch) => send("PATCH", patch, "No se guardó", undefined)} />
              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                <button type="button" disabled={busy} onClick={() => void regenerate()} className={buttonClass({ variant: "ghost" })}>
                  <HugeiconsIcon icon={RefreshIcon} size={15} aria-hidden="true" /> Cambiar enlace
                </button>
                <button type="button" disabled={busy} onClick={() => void disable()} className={buttonClass({ variant: "ghost", className: "text-danger!" })}>Dejar de compartir</button>
              </div>
            </>
          )}
        </div>
      )}
    </KbDialog>
  );
}

/** Nombre, etiquetas e icono de la pestaña: opcional y plegado, porque casi nunca se toca. */
function ShareLook({ data, isFolder, busy, onSave }: { data: ShareResponse; isFolder: boolean; busy: boolean; onSave: (patch: Record<string, unknown>) => Promise<boolean> }) {
  const id = useId();
  const [title, setTitle] = useState(data.publicTitle ?? "");
  const [tags, setTags] = useState(data.shareTags ?? "");
  const [icon, setIcon] = useState(data.shareIcon);
  const [color, setColor] = useState(data.shareIconBg && /^#[0-9a-fA-F]{6}$/.test(data.shareIconBg) ? data.shareIconBg : DEFAULT_SHARE_ICON_BG);
  const saved = useRef({ title, tags, icon, color });
  const current = shareFaviconIcon(icon);

  const saveText = async () => {
    if (title === saved.current.title && tags === saved.current.tags) return;
    if (await onSave({ publicTitle: title, shareTags: tags })) saved.current = { ...saved.current, title, tags };
  };
  const saveIcon = async (nextIcon: string | null, nextColor: string) => {
    setIcon(nextIcon);
    setColor(nextColor);
    if (await onSave({ shareIcon: nextIcon, shareIconBg: nextIcon ? nextColor : null })) saved.current = { ...saved.current, icon: nextIcon, color: nextColor };
    else {
      setIcon(saved.current.icon);
      setColor(saved.current.color);
    }
  };

  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium underline-offset-2 hover:underline">
        {isFolder ? "Nombre e icono que verá el cliente" : "Icono de la pestaña del navegador"}
      </summary>
      <div className="flex flex-col gap-4 pt-2">
        {isFolder && (
          <>
            <div>
              <label htmlFor={`${id}-title`} className="mb-1.5 block text-sm font-medium">Nombre al compartir</label>
              <input id={`${id}-title`} value={title} onChange={(event) => setTitle(event.target.value)} onBlur={() => void saveText()} placeholder="Vacío: el nombre de la carpeta" className="crm-input w-full" />
            </div>
            <div>
              <label htmlFor={`${id}-tags`} className="mb-1.5 block text-sm font-medium">Etiquetas</label>
              <input id={`${id}-tags`} value={tags} onChange={(event) => setTags(event.target.value)} onBlur={() => void saveText()} placeholder="propuesta, diseño" className="crm-input w-full" />
            </div>
          </>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-control" style={{ backgroundColor: color }}>
            {current ? <HugeiconsIcon icon={current.icon} size={22} color={iconStrokeForBackground(color)} /> : <span className="text-xs font-medium" style={{ color: iconStrokeForBackground(color) }}>CRM</span>}
          </span>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            Color de fondo
            {/* Se guarda al soltar el selector: arrastrar no manda una petición por tono. */}
            <input
              type="color"
              value={color}
              disabled={!icon}
              onChange={(event) => setColor(event.target.value)}
              onBlur={() => color !== saved.current.color && void saveIcon(icon, color)}
              className="h-11 lg:h-10 w-12 cursor-pointer rounded border border-line bg-transparent p-0.5 disabled:cursor-not-allowed disabled:opacity-40"
            />
          </label>
          {icon && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void saveIcon(null, DEFAULT_SHARE_ICON_BG)}>Usar el del CRM</Button>}
        </div>
        <div role="group" aria-label="Icono" className="grid grid-cols-6 gap-1 sm:grid-cols-7">
          {SHARE_FAVICON_ICONS.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={busy}
              aria-label={item.label}
              title={item.label}
              aria-pressed={icon === item.id}
              onClick={() => void saveIcon(item.id, color)}
              className={`flex h-11 lg:h-10 items-center justify-center rounded-control border outline-none focus-visible:ring-2 focus-visible:ring-focus ${icon === item.id ? "border-action-ink bg-nav-active" : "border-transparent hover:bg-nav-hover"}`}
            >
              <HugeiconsIcon icon={item.icon} size={18} />
            </button>
          ))}
        </div>
      </div>
    </details>
  );
}
