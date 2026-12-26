"use client";

import { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon, Message01Icon, PencilEdit01Icon } from "@hugeicons/core-free-icons";
import KbMarkdown from "@/src/components/kb/KbMarkdown";
import KbPublicPageNav from "@/src/components/kb/KbPublicPageNav";
import KbSuggestionAnchors from "@/src/components/kb/KbSuggestionAnchors";
import {
  anchorSuggestion,
  COMMENTATOR_ONBOARDING_KEY,
  getNoteKeys,
  getStoredGuestIdentity,
  rememberNoteKey,
  setStoredGuestIdentity,
} from "@/src/lib/kb-suggestions";
import { getMarkdownTheme, type KbMarkdownThemeId } from "@/src/lib/kb-markdown-themes";
import {
  flattenPublicDocuments,
  resolvePublicPageNav,
} from "@/src/lib/kb-public-nav";
import type { PublicTreeNode } from "@/src/lib/kb-share-access";
import type { KbShareRole, KbSuggestionType } from "@prisma/client";
import { Button, EmptyState, ErrorState, Segmented, Skeleton, buttonClass } from "@/src/components/ui";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { KbSheet, useKbSheet } from "@/src/components/kb/KbSheet";
import { KbSheetToolbar } from "@/src/components/kb/KbSheetToolbar";
import { KbTitleField } from "@/src/components/kb/KbTitleField";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { kbRequest } from "@/src/lib/kb-client";
import { buildMarkdownIndex } from "@/src/lib/kb-markdown-index";
import { readProseSelection, type ProseSelection } from "@/src/lib/kb-suggestion-anchors";
import { kbTimeAgo } from "@/src/lib/kb-time";
import { kbTextVersion } from "@/src/lib/kb-version";

type PublicPage = {
  id: string;
  title: string;
  content: string;
  isFolder: boolean;
  markdownTheme: string;
  role: KbShareRole;
  rootPageId: string;
};

type Suggestion = {
  id: string;
  authorName: string;
  type: KbSuggestionType;
  startOffset: number | null;
  endOffset: number | null;
  selectedText: string | null;
  suggestedText: string | null;
  comment: string | null;
  status: string;
  createdAt: string;
};

const TYPE_LABELS: Record<KbSuggestionType, string> = {
  COMMENT: "Nota",
  REPLACE: "Cambio propuesto",
  DELETE: "Propone quitar",
  INSERT: "Propone añadir",
};

const COLUMN = { paddingInline: "max(clamp(16px, 4vw, 40px), calc((100% - 708px) / 2))" };

export function PublicLoadingShell() {
  return (
    <div className="min-h-screen bg-surface-elevated px-4 py-16">
      <div className="mx-auto max-w-[708px]"><Skeleton shape="rows" count={6} label="Abriendo el documento" /></div>
    </div>
  );
}

/** El enlace no abre nada: se dice por qué y qué hacer. Un fallo de conexión se puede reintentar. */
export function PublicProblem({ missing, onRetry, homeHref }: { missing: boolean; onRetry: () => void; homeHref?: string }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface-elevated p-4">
      <h1 className="sr-only">{missing ? "Este enlace no funciona" : "No se pudo abrir el documento"}</h1>
      {missing ? (
        <EmptyState
          title="Este enlace no funciona"
          body="Puede que lo hayan cambiado o que ya no se comparta. Pide un enlace nuevo a la persona que te lo envió."
          action={homeHref ? <Link href={homeHref} className={buttonClass({ variant: "secondary" })}>Ver los demás documentos</Link> : undefined}
        />
      ) : (
        <ErrorState title="No se pudo abrir el documento" onRetry={onRetry} />
      )}
    </main>
  );
}

function GuestNameForm({ onDone }: { onDone: (name: string, email: string) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-app p-4">
      <form
        className="w-full max-w-sm rounded-surface border border-line bg-surface-elevated p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) onDone(name.trim(), email.trim());
        }}
      >
        <h1 className="mb-1 text-lg font-semibold text-text-primary">¿Cómo te llamas?</h1>
        <p className="mb-4 text-sm text-text-secondary">Tu nombre aparecerá junto a lo que escribas.</p>
        <label htmlFor="guest-name" className="mb-1 block text-sm font-medium text-text-primary">Nombre</label>
        <input id="guest-name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required autoFocus className="crm-input mb-3 w-full" />
        <label htmlFor="guest-email" className="mb-1 block text-sm font-medium text-text-primary">Correo (opcional)</label>
        <input id="guest-email" value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" className="crm-input mb-4 w-full" />
        <Button type="submit" disabled={!name.trim()} className="w-full">Continuar</Button>
      </form>
    </main>
  );
}

function CommentatorOnboardingModal({ onClose }: { onClose: () => void }) {
  return (
    <KbDialog open onClose={onClose} title="Cómo dejar notas" className="sm:max-w-md" footer={<Button onClick={onClose}>Empezar</Button>}>
      <ol className="list-decimal space-y-3 pl-5 text-sm">
        <li>Selecciona un trozo del documento y pulsa «Dejar nota».</li>
        <li>Escribe una nota, propón otro texto o pide quitarlo.</li>
        <li>El documento no cambia: el equipo revisa cada propuesta.</li>
      </ol>
      <p className="mt-4 text-sm text-text-secondary">Para algo general, usa «Nota sobre todo el documento» en la lista de notas.</p>
    </KbDialog>
  );
}

/** El motivo que da el servidor, si lo hay: «no se envió» a secas invita a repetir lo mismo. */
function sendProblem(result: { status: number; error: string; body?: unknown }): string {
  const reason = [400, 403, 409, 429].includes(result.status) ? (result.body as { error?: string } | null | undefined)?.error : undefined;
  return `${reason ?? result.error}. Lo que escribiste sigue aquí`;
}

type SuggestionData = { type: KbSuggestionType; suggestedText?: string; comment?: string };

function SuggestionModal({
  selectedText,
  startOffset,
  content,
  title = "Nueva nota",
  submitLabel = "Enviar",
  initial,
  onClose,
  onSubmit,
}: {
  /** Vacío: la nota es sobre todo el documento. */
  selectedText: string;
  startOffset: number | null;
  /** Texto del documento: antes de enviar se comprueba que el cambio se podrá aplicar. */
  content: string;
  title?: string;
  submitLabel?: string;
  initial?: { type: KbSuggestionType; suggestedText?: string | null; comment?: string | null };
  onClose: () => void;
  /** Devuelve por qué no se envió. Se enseña aquí dentro: un aviso flotante quedaría tapado por la ventana. */
  onSubmit: (data: SuggestionData) => Promise<string | null>;
}) {
  const [mode, setMode] = useState<"comment" | "replace" | "delete">(initial?.type === "REPLACE" ? "replace" : initial?.type === "DELETE" ? "delete" : "comment");
  const [suggestedText, setSuggestedText] = useState(initial?.suggestedText ?? selectedText);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [submitting, setSubmitting] = useState(false);
  // Una nota sin texto, o un cambio igual al original, no dice nada.
  const empty = mode === "comment" ? !comment.trim() : mode === "replace" ? suggestedText === selectedText && !comment.trim() : false;
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async () => {
    const type = mode === "comment" ? "COMMENT" : mode === "replace" ? "REPLACE" : "DELETE";
    const proposed = mode === "replace" ? suggestedText : mode === "delete" ? "" : undefined;
    const check = anchorSuggestion(content, { type, selectedText, suggestedText: proposed ?? null, startOffset });
    if (!check.ok) return setProblem(check.reason);
    setProblem(null);
    setSubmitting(true);
    setProblem(await onSubmit({ type, suggestedText: proposed, comment: comment || undefined }));
    setSubmitting(false);
  };

  return (
    <KbDialog
      open
      onClose={() => !submitting && onClose()}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>Cancelar</Button>
          <Button onClick={() => void submit()} loading={submitting} disabled={empty}>{submitLabel}</Button>
        </>
      }
    >
      {selectedText && (
        <>
          <p className="mb-4 line-clamp-5 whitespace-pre-line rounded-control bg-surface-sidebar p-3 text-sm leading-relaxed text-text-secondary-strong">«{selectedText}»</p>
          <div className="mb-4">
            <Segmented label="Qué propones" value={mode} onChange={(value) => { setMode(value as typeof mode); setProblem(null); }} options={[{ value: "comment", label: "Nota" }, { value: "replace", label: "Cambiar" }, { value: "delete", label: "Quitar" }]} />
          </div>
        </>
      )}
      {problem && <p role="alert" className="mb-4 rounded-control bg-warning-soft p-3 text-sm text-text-primary">{problem}.</p>}
      {mode === "replace" && (
        <>
          <label htmlFor="suggestion-text" className="mb-1 block text-sm font-medium">Texto propuesto</label>
          <textarea id="suggestion-text" value={suggestedText} onChange={(event) => { setSuggestedText(event.target.value); setProblem(null); }} className="crm-input mb-4 min-h-28 w-full leading-relaxed" />
        </>
      )}
      <label htmlFor="suggestion-comment" className="mb-1 block text-sm font-medium">{mode === "comment" ? "Nota" : "Comentario (opcional)"}</label>
      <textarea id="suggestion-comment" value={comment} onChange={(event) => setComment(event.target.value)} className="crm-input min-h-28 w-full leading-relaxed" />
    </KbDialog>
  );
}

function DeleteConfirmModal({ suggestion, onClose, onConfirm, deleting }: { suggestion: Suggestion; onClose: () => void; onConfirm: () => void; deleting: boolean }) {
  return (
    <KbDialog
      open
      onClose={onClose}
      title="Eliminar la nota"
      description="No se puede deshacer."
      className="sm:max-w-sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={deleting}>Cancelar</Button>
          <Button onClick={onConfirm} loading={deleting} className="bg-danger! text-white!">Eliminar</Button>
        </>
      }
    >
      <p className="line-clamp-4 text-sm text-text-secondary-strong">{suggestion.comment || suggestion.suggestedText || `«${suggestion.selectedText ?? ""}»`}</p>
    </KbDialog>
  );
}

type CommentsProps = {
  suggestions: Suggestion[];
  noteKeys: Record<string, string>;
  accentColor: string;
  activeSuggestionId: string | null;
  missingAnchorIds: Set<string>;
  onSelect: (id: string) => void;
  onEdit: (suggestion: Suggestion) => void;
  onDelete: (suggestion: Suggestion) => void;
  onGeneralNote: () => void;
};

const NOTE_ACTION = "flex size-11 items-center justify-center rounded-control text-text-secondary-strong outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus";

function CommentsList({ suggestions, noteKeys, accentColor, activeSuggestionId, missingAnchorIds, onSelect, onEdit, onDelete, onGeneralNote }: CommentsProps) {
  const general = <Button variant="secondary" size="sm" className="w-full" onClick={onGeneralNote}>Nota sobre todo el documento</Button>;
  if (suggestions.length === 0) return <EmptyState title="Aún no hay notas" body="Selecciona un trozo del documento para dejar la primera." action={general} />;
  return (
    <>
    <div className="mb-3">{general}</div>
    <ul className="flex flex-col gap-3" style={{ ["--comment-accent" as string]: accentColor }}>
      {suggestions.map((item) => {
        const isMine = Boolean(noteKeys[item.id]);
        return (
          <li key={item.id} className={`kb-comment-card rounded-control border p-3 text-sm text-text-primary ${activeSuggestionId === item.id ? "is-active" : "border-line"}`}>
            <button type="button" aria-pressed={activeSuggestionId === item.id} onClick={() => onSelect(item.id)} className="block min-h-11 w-full rounded-[6px] text-left outline-none focus-visible:ring-2 focus-visible:ring-focus">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-medium">{item.authorName}{isMine && " (tú)"}</span>
                <span className="text-xs text-text-secondary-strong">{TYPE_LABELS[item.type]} · {kbTimeAgo(item.createdAt)}</span>
              </span>
              <span className="mt-1.5 line-clamp-3 block text-text-secondary-strong">{item.selectedText ? `«${item.selectedText}»` : "Sobre todo el documento"}</span>
              {item.suggestedText && item.type === "REPLACE" && <span className="mt-1 block font-medium text-success">{item.suggestedText}</span>}
              {item.comment && <span className="mt-1.5 block">{item.comment}</span>}
              {missingAnchorIds.has(item.id) && item.selectedText && <span className="mt-1.5 block text-xs font-medium text-warning">Ese texto ya no está en el documento.</span>}
            </button>
            {isMine && (
              <div className="-mb-1.5 -ml-1.5 mt-1 flex">
                <button type="button" onClick={() => onEdit(item)} aria-label="Editar la nota" title="Editar" className={NOTE_ACTION}><HugeiconsIcon icon={PencilEdit01Icon} size={16} /></button>
                <button type="button" onClick={() => onDelete(item)} aria-label="Eliminar la nota" title="Eliminar" className={NOTE_ACTION}><HugeiconsIcon icon={Delete02Icon} size={16} /></button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
    </>
  );
}

export default function KbPublicViewer({
  token,
  pageId,
  shareMeta,
}: {
  token: string;
  pageId: string;
  shareMeta: {
    role: KbShareRole;
    page: { id: string; title: string; isFolder: boolean };
    tree: PublicTreeNode[];
  };
}) {
  const router = useRouter();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const [guestName, setGuestName] = useState<string | null>(null);
  const [guestEmail, setGuestEmail] = useState("");
  const [guestReady, setGuestReady] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [page, setPage] = useState<PublicPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<"missing" | "failed" | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error" | "conflict">("idle");
  /** Por qué no se guardó, cuando reintentar no lo arregla. */
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState({ title: "", content: "" });
  const [conflict, setConflict] = useState<{ title: string; content: string } | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [noteKeys, setNoteKeys] = useState<Record<string, string>>({});
  const [activeSuggestionId, setActiveSuggestionId] = useState<string | null>(null);
  const [missingAnchorIds, setMissingAnchorIds] = useState<Set<string>>(new Set());
  const [selectionModal, setSelectionModal] = useState<ProseSelection | null>(null);
  /** Trozo seleccionado ahora mismo y dónde poner el botón «Dejar nota». */
  const [picked, setPicked] = useState<(ProseSelection & { x: number; y: number }) | null>(null);
  /** Con el dedo aún sobre «Dejar nota», el botón no se esconde aunque la selección ya se haya quitado. */
  const pressingNote = useRef(false);
  const [editModal, setEditModal] = useState<Suggestion | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<Suggestion | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const sheet = useKbSheet();
  const savingRef = useRef<Promise<{ title: string; content: string } | null> | null>(null);
  const proseContainerRef = useRef<HTMLDivElement>(null);

  const role = shareMeta.role;
  const isCommentator = role === "COMMENTATOR";
  const needsGuestIdentity = role === "COMMENTATOR" || role === "EDITOR";

  const pageNav = useMemo(() => {
    if (!shareMeta.page.isFolder || shareMeta.tree.length === 0) return null;
    const pages = flattenPublicDocuments(shareMeta.tree);
    return resolvePublicPageNav(pages, pageId);
  }, [shareMeta, pageId]);

  const showPageNav = pageNav !== null && pageNav.total > 1;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pageId]);

  useLayoutEffect(() => {
    const stored = getStoredGuestIdentity();
    if (stored.name) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preferencias del navegador: solo se conocen después de montar.
      setGuestName(stored.name);
      setGuestEmail(stored.email);
    }
    setGuestReady(true);
  }, []);

  useEffect(() => {
    if (!guestName || !isCommentator) return;
    const seen = localStorage.getItem(COMMENTATOR_ONBOARDING_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferencias del navegador: solo se conocen después de montar.
    if (!seen) setShowOnboarding(true);
  }, [guestName, isCommentator]);

  const dismissOnboarding = () => {
    localStorage.setItem(COMMENTATOR_ONBOARDING_KEY, "1");
    setShowOnboarding(false);
  };

  const loadPage = useCallback(async () => {
    setLoading(true);
    setProblem(null);
    const result = await kbRequest<PublicPage>(`/api/public/kb/share/${token}/pages/${pageId}`, "No se pudo abrir");
    if (!result.ok) {
      setProblem(result.status === 404 || result.status === 403 ? "missing" : "failed");
      setLoading(false);
      return;
    }
    const data = result.data;
    if (data.isFolder) {
      router.replace(`/docs/s/${token}`);
      return;
    }
    setPage(data);
    setTitle(data.title);
    setContent(data.content);
    setSaved({ title: data.title, content: data.content });
    setSaveState("idle");
    setConflict(null);
    setLoading(false);
  }, [token, pageId, router]);

  const loadSuggestions = useCallback(async () => {
    if (!isCommentator) return;
    const result = await kbRequest<Suggestion[]>(`/api/public/kb/share/${token}/pages/${pageId}/suggestions`, "No se pudieron leer las notas");
    if (result.ok) {
      setNoteKeys((prev) => ({ ...getNoteKeys(), ...prev }));
      setSuggestions(result.data);
    } else addToast(result.error, "error");
  }, [token, pageId, isCommentator, addToast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    loadPage();
    setActiveSuggestionId(null);
    setMissingAnchorIds(new Set());
  }, [loadPage]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    loadSuggestions();
  }, [loadSuggestions]);

  const dirty = role === "EDITOR" && page !== null && !loading && (title !== saved.title || content !== saved.content);

  const save = useCallback(async () => {
    if (savingRef.current) return;
    setSaveState("saving");
    const sent = { title, content };
    const work = kbRequest(`/api/public/kb/share/${token}/pages/${pageId}`, "No se guardó", { method: "PATCH", body: { ...sent, baseVersion: kbTextVersion(saved) } });
    savingRef.current = work.then((result) => (result.ok ? sent : null));
    const result = await work;
    savingRef.current = null;
    if (result.ok) {
      setSaved(sent);
      setSaveState("saved");
      return;
    }
    const current = result.status === 409 ? (result.body as { current?: { title: string; content: string } } | null)?.current : undefined;
    if (current) setConflict(current);
    setSaveProblem(result.status === 413 ? ((result.body as { error?: string } | null)?.error ?? null) : null);
    setSaveState(current ? "conflict" : "error");
  }, [title, content, saved, token, pageId]);

  // Al pasar a otro documento, lo que faltaba por guardar se envía en el momento (la vista se monta de nuevo en cada uno).
  const pendingRef = useRef({ dirty: false, title, content, saved });
  useLayoutEffect(() => {
    pendingRef.current = { dirty: dirty && !conflict, title, content, saved };
  });
  useEffect(
    () => () => {
      const pending = pendingRef.current;
      if (!pending.dirty) return;
      const flying = savingRef.current;
      void (async () => {
        const base = (await flying) ?? pending.saved;
        if (base.title === pending.title && base.content === pending.content) return;
        await kbRequest(`/api/public/kb/share/${token}/pages/${pageId}`, "No se guardó", { method: "PATCH", body: { title: pending.title, content: pending.content, baseVersion: kbTextVersion(base) } });
      })();
    },
    [token, pageId],
  );

  // Con un choque o un fallo sin resolver, salir perdería el texto: se pregunta antes.
  const mustAsk = dirty && (conflict !== null || saveState === "error");
  const goTo = useCallback(
    async (href: string) => {
      if (mustAsk && !(await confirm({ title: "Hay texto sin guardar", description: "Si sales ahora, se pierde lo que escribiste.", confirmText: "Salir sin guardar", variant: "danger" }))) return;
      router.push(href);
    },
    [confirm, mustAsk, router],
  );

  // Solo se guarda si algo cambió: abrir el documento no lo escribe.
  useEffect(() => {
    if (!dirty || conflict) return;
    const timer = setTimeout(() => void save(), 1500);
    return () => clearTimeout(timer);
  }, [dirty, conflict, save]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (!showPageNav || !pageNav) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectionModal || editModal || deleteConfirm || showOnboarding || commentsOpen) return;
      const target = e.target as HTMLElement;
      // Con una tecla más, la flecha es para seleccionar texto o para el navegador.
      if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) return;

      if (e.key === "ArrowLeft" && pageNav.prev) {
        e.preventDefault();
        void goTo(`/docs/s/${token}/${pageNav.prev.id}`);
      } else if (e.key === "ArrowRight" && pageNav.next) {
        e.preventDefault();
        void goTo(`/docs/s/${token}/${pageNav.next.id}`);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showPageNav, pageNav, token, goTo, selectionModal, editModal, deleteConfirm, showOnboarding, commentsOpen]);

  const handleGuestDone = (name: string, email: string) => {
    setStoredGuestIdentity(name, email);
    setGuestName(name);
    setGuestEmail(email);
  };

  // Vale cualquier forma de seleccionar: ratón, dedo o teclado. Seleccionar solo ofrece el botón; no abre nada.
  const markdownIndex = useMemo(() => (isCommentator ? buildMarkdownIndex(content) : null), [isCommentator, content]);
  const canPick = Boolean(isCommentator && guestName) && !selectionModal && !editModal && !deleteConfirm && !commentsOpen;
  useEffect(() => {
    if (!canPick) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      if (pressingNote.current) return;
      const prose = proseContainerRef.current?.querySelector<HTMLElement>(".kb-prose");
      const found = prose ? readProseSelection(prose, window.getSelection(), markdownIndex) : null;
      if (!found) return setPicked(null);
      const box = found.range.getBoundingClientRect();
      const x = Math.min(Math.max(box.left + box.width / 2, 90), window.innerWidth - 90);
      const y = Math.min(Math.max(box.bottom + 8, 8), window.innerHeight - 60);
      setPicked({ text: found.text, startOffset: found.startOffset, x, y });
    };
    // Tocar el botón en el teléfono quita la selección antes del toque: se espera un poco antes de esconderlo.
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(read, 250);
    };
    document.addEventListener("selectionchange", later);
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", later);
      window.removeEventListener("scroll", later);
      window.removeEventListener("resize", later);
    };
  }, [canPick, markdownIndex]);

  const openNote = ({ text, startOffset }: ProseSelection) => {
    setPicked(null);
    setCommentsOpen(false);
    setSelectionModal({ text, startOffset });
  };

  const submitSuggestion = async (data: SuggestionData): Promise<string | null> => {
    if (!selectionModal || !guestName) return null;
    const result = await kbRequest<Suggestion & { noteKey: string }>(`/api/public/kb/share/${token}/pages/${pageId}/suggestions`, "No se envió", {
      method: "POST",
      body: {
        authorName: guestName,
        authorEmail: guestEmail || undefined,
        type: data.type,
        selectedText: selectionModal.text || undefined,
        suggestedText: data.suggestedText,
        comment: data.comment,
        startOffset: selectionModal.startOffset,
        baseVersion: kbTextVersion({ title: "", content }),
      },
    });
    // La ventana sigue abierta con lo escrito: se puede volver a enviar.
    if (!result.ok) return sendProblem(result);
    setSelectionModal(null);
    window.getSelection()?.removeAllRanges();
    const { noteKey, ...note } = result.data;
    rememberNoteKey(note.id, noteKey);
    setNoteKeys((prev) => ({ ...prev, [note.id]: noteKey }));
    setSuggestions((prev) => [...prev, note]);
    setActiveSuggestionId(result.data.id);
    addToast("Enviado al equipo", "success");
    return null;
  };

  const submitEditSuggestion = async (data: SuggestionData): Promise<string | null> => {
    if (!editModal || !guestName) return null;
    const result = await kbRequest<Suggestion>(`/api/public/kb/share/${token}/pages/${pageId}/suggestions/${editModal.id}`, "No se guardó", {
      method: "PATCH",
      body: { noteKey: noteKeys[editModal.id], type: data.type, suggestedText: data.suggestedText, comment: data.comment },
    });
    if (!result.ok) return sendProblem(result);
    setSuggestions((prev) => prev.map((item) => (item.id === result.data.id ? result.data : item)));
    setEditModal(null);
    setActiveSuggestionId(result.data.id);
    return null;
  };

  const deleteSuggestion = async (suggestionId: string) => {
    if (!guestName) return;

    setDeleting(true);
    const result = await kbRequest(`/api/public/kb/share/${token}/pages/${pageId}/suggestions/${suggestionId}`, "No se eliminó", { method: "DELETE", body: { noteKey: noteKeys[suggestionId] } });
    setDeleting(false);
    if (!result.ok && result.status !== 404) return addToast(result.error, "error");
    setSuggestions((prev) => prev.filter((item) => item.id !== suggestionId));
    setActiveSuggestionId((prev) => (prev === suggestionId ? null : prev));
    setDeleteConfirm(null);
  };

  const handleSelectSuggestion = useCallback((id: string) => {
    setActiveSuggestionId(id);
  }, []);

  const handleAnchorsChange = useCallback(
    (result: { anchoredIds: Set<string>; missingIds: Set<string> }) => {
      setMissingAnchorIds(result.missingIds);
    },
    []
  );

  if (!guestReady) {
    return <PublicLoadingShell />;
  }

  if (needsGuestIdentity && !guestName) {
    return <GuestNameForm onDone={handleGuestDone} />;
  }

  if (loading) {
    return <PublicLoadingShell />;
  }

  if (problem || !page) {
    return <PublicProblem missing={problem === "missing"} onRetry={() => void loadPage()} homeHref={shareMeta.page.isFolder ? `/docs/s/${token}` : undefined} />;
  }

  const themeId = (page.markdownTheme || "minimal") as KbMarkdownThemeId;
  const themeTokens = getMarkdownTheme(themeId);
  const comments = {
    suggestions,
    noteKeys,
    accentColor: themeTokens.accent,
    activeSuggestionId,
    missingAnchorIds,
  };

  const imageBase = `/api/public/kb/share/${token}/pages/${pageId}/images`;

  const documentBody = (
    <>
      {role === "EDITOR" ? (
        <>
          <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-2 text-sm">
            <span className="opacity-80">Editas como {guestName}</span>
            {saveState === "error" ? (
              <span role="alert" className="flex items-center gap-1 font-medium">
                {saveProblem ?? "No se guardó"}
                <button type="button" onClick={() => void save()} className="min-h-11 px-2 font-semibold underline underline-offset-2">Reintentar</button>
              </span>
            ) : (
              <span role="status">{saveState === "conflict" ? "Sin guardar" : dirty || saveState === "saving" ? "Guardando…" : saveState === "saved" ? "Guardado" : "Se guarda solo"}</span>
            )}
          </div>
          {conflict && (
            <div role="alert" className="mb-4 rounded-control bg-warning-soft p-3 text-sm text-text-primary">
              <p className="mb-2"><span className="font-medium">Alguien cambió este documento mientras escribías.</span> Lo tuyo no se ha guardado todavía.</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => { setSaved(conflict); setConflict(null); setSaveState("idle"); }}>Guardar el mío</Button>
                <Button size="sm" variant="secondary" onClick={() => { setTitle(conflict.title); setContent(conflict.content); setSaved(conflict); setConflict(null); setSaveState("idle"); }}>Usar la otra versión</Button>
              </div>
            </div>
          )}
          <h1 className="sr-only">{title || "Sin título"}</h1>
          <KbTitleField value={title} onChange={setTitle} placeholder="Sin título" label="Título" className="mb-6 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl" />
          <KbSheetToolbar sheet={sheet} className="mb-4 rounded-control border-x border-t" />
          <KbSheet
            sheet={sheet}
            value={content}
            onChange={setContent}
            theme={themeId}
            label="Texto del documento"
            imageBase={imageBase}
            rawNote="Esto se guarda tal cual. Aquí no se puede cambiar."
          />
        </>
      ) : (
        <>
          <h1 className="mb-8 text-3xl font-semibold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-4xl">{title || "Sin título"}</h1>
          <div
            ref={proseContainerRef}
            className={isCommentator ? "kb-commentator-doc select-text" : ""}
          >
            <KbMarkdown content={content} theme={themeId} imageBase={imageBase} />
          </div>
          {canPick && picked && (
            <Button
              className="fixed z-40 select-none shadow-overlay max-md:bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] max-md:left-4 md:left-(--pick-x) md:top-(--pick-y) md:-translate-x-1/2"
              style={{ ["--pick-x" as string]: `${picked.x}px`, ["--pick-y" as string]: `${picked.y}px` }}
              onMouseDown={(event) => event.preventDefault()}
              onPointerDown={() => { pressingNote.current = true; }}
              onPointerUp={() => { pressingNote.current = false; }}
              onPointerCancel={() => { pressingNote.current = false; }}
              onPointerLeave={() => { pressingNote.current = false; }}
              onClick={() => openNote(picked)}
            >
              <HugeiconsIcon icon={Message01Icon} size={16} aria-hidden="true" />
              Dejar nota
            </Button>
          )}
        </>
      )}
    </>
  );

  return (
    <>
      {showOnboarding && isCommentator && (
        <CommentatorOnboardingModal onClose={dismissOnboarding} />
      )}

      <div
        className="flex min-h-screen min-w-0 flex-col overflow-x-clip md:flex-row"
        style={isCommentator ? undefined : { backgroundColor: themeTokens.bg, color: themeTokens.text }}
      >
        {isCommentator && guestName && (
          <aside aria-label="Notas" className="hidden shrink-0 flex-col border-r border-line bg-surface-elevated text-text-primary md:sticky md:top-0 md:flex md:h-screen md:w-72 lg:w-80">
            <h2 className="shrink-0 border-b border-line px-4 py-4 text-base font-semibold">Notas {suggestions.length > 0 && <span className="font-normal tabular-nums text-text-secondary">{suggestions.length}</span>}</h2>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <CommentsList {...comments} onSelect={handleSelectSuggestion} onEdit={setEditModal} onDelete={setDeleteConfirm} onGeneralNote={() => openNote({ text: "", startOffset: null })} />
            </div>
          </aside>
        )}

        <main
          className={`relative min-w-0 flex-1 overflow-x-clip pb-24 md:py-10 ${showPageNav ? "pt-0" : "pt-10"}`}
          style={{ backgroundColor: themeTokens.bg, color: themeTokens.text }}
        >
          {showPageNav && pageNav && (
            <KbPublicPageNav
              token={token}
              nav={pageNav}
              onNavigate={mustAsk ? goTo : undefined}
              folderTitle={shareMeta.page.title}
              hasLeftSidebar={isCommentator && !!guestName}
            />
          )}
          <div
            className={showPageNav ? "mt-7 md:mt-0" : ""}
            style={COLUMN}
          >
            {documentBody}
          </div>
        </main>
      </div>

      {isCommentator && guestName && (
        <>
          <button
            type="button"
            onClick={() => setCommentsOpen(true)}
            className="fixed bottom-5 right-5 z-40 flex size-14 items-center justify-center rounded-full bg-action-primary text-action-primary-foreground md:hidden"
            style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
            aria-label={suggestions.length > 0 ? `Ver notas: ${suggestions.length}` : "Ver notas"}
          >
            <HugeiconsIcon icon={Message01Icon} size={22} aria-hidden="true" />
            {suggestions.length > 0 && (
              <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-surface-elevated bg-text-primary px-1 text-xs font-semibold tabular-nums text-surface-elevated">
                {suggestions.length}
              </span>
            )}
          </button>
          <KbDialog open={commentsOpen} onClose={() => setCommentsOpen(false)} title="Notas" description="Selecciona un trozo del documento y pulsa «Dejar nota».">
            <CommentsList
              {...comments}
              onSelect={(id) => { handleSelectSuggestion(id); setCommentsOpen(false); }}
              onEdit={(suggestion) => { setCommentsOpen(false); setEditModal(suggestion); }}
              onDelete={(suggestion) => { setCommentsOpen(false); setDeleteConfirm(suggestion); }}
              onGeneralNote={() => openNote({ text: "", startOffset: null })}
            />
          </KbDialog>
        </>
      )}

      {isCommentator && suggestions.length > 0 && (
        <KbSuggestionAnchors
          suggestions={suggestions}
          activeSuggestionId={activeSuggestionId}
          onSelect={handleSelectSuggestion}
          proseContainerRef={proseContainerRef}
          markdownContent={content}
          onAnchorsChange={handleAnchorsChange}
        />
      )}

      {selectionModal && (
        <SuggestionModal
          selectedText={selectionModal.text}
          startOffset={selectionModal.startOffset}
          content={content}
          onClose={() => setSelectionModal(null)}
          onSubmit={submitSuggestion}
        />
      )}

      {editModal && (
        <SuggestionModal
          selectedText={editModal.selectedText ?? ""}
          startOffset={editModal.startOffset}
          content={content}
          title="Editar la nota"
          submitLabel="Guardar"
          initial={{
            type: editModal.type,
            suggestedText: editModal.suggestedText,
            comment: editModal.comment,
          }}
          onClose={() => setEditModal(null)}
          onSubmit={submitEditSuggestion}
        />
      )}

      {deleteConfirm && (
        <DeleteConfirmModal
          suggestion={deleteConfirm}
          deleting={deleting}
          onClose={() => !deleting && setDeleteConfirm(null)}
          onConfirm={() => deleteSuggestion(deleteConfirm.id)}
        />
      )}
    </>
  );
}

export type { PublicTreeNode } from "@/src/lib/kb-share-access";
