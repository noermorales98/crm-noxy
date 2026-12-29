"use client";

import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { KbFolderHint } from "@/src/components/kb/KbFolderHint";
import KbRelationsInline, { type KbRelation } from "@/src/components/kb/KbRelationsInline";
import KbEditorNavbar, { type KbBreadcrumb, type KbViewMode } from "@/src/components/kb/KbEditorNavbar";
import { KbReaderBar, type KbReaderStart } from "@/src/components/kb/KbReaderBar";
import { KbOutline } from "@/src/components/kb/KbOutline";
import { KbSheet, useKbSheet } from "@/src/components/kb/KbSheet";
import { KbSheetToolbar, useModKey } from "@/src/components/kb/KbSheetToolbar";
import KbIconPicker from "@/src/components/kb/KbIconPicker";
import PageIcon from "@/src/components/kb/PageIcon";
import KbFolderView, { type KbChildRow, type KbTreeNodeDto } from "@/src/components/kb/KbFolderView";
import KbMarkdown from "@/src/components/kb/KbMarkdown";
import { KbTitleField } from "@/src/components/kb/KbTitleField";
import KbSuggestionsReviewSidebar from "@/src/components/kb/KbSuggestionsReviewSidebar";
import KbEditorAiBar from "@/src/components/kb/KbEditorAiBar";
import KbRevisionHistoryPanel, { type KbRevision } from "@/src/components/kb/KbRevisionHistoryPanel";
import type { KbShareSummary } from "@/src/components/kb/KbSharePanel";
import { Button } from "@/src/components/ui";
import type { KbFolderStats } from "@/src/lib/kb-folder-stats";
import type { KbIconSelection } from "@/src/lib/kb-icons";
import { DEFAULT_MARKDOWN_THEME, getMarkdownTheme, type KbMarkdownThemeId } from "@/src/lib/kb-markdown-themes";
import { renderPagesToPdf } from "@/src/lib/kb-pdf-export";
import { slugifyPdfFilename } from "@/src/lib/kb-pdf-tree";
import { useOptionalKbContext } from "@/src/context/KbContext";
import { useToast } from "@/src/context/ToastContext";
import { kbWordCount } from "@/src/lib/kb-search-snippet";
import { sendToNotion } from "@/src/lib/notion-client";
import { KB_RENAMED_EVENT, type KbRenamedDetail } from "@/src/lib/kb-client";
import { clearOldKbDraft, draftDecision, loadKbDraft, loadOldKbDraft, sameKbFields, saveOldKbDraft, type KbDocFields, type KbDraft } from "@/src/lib/kb-draft";
import { applyKbFormat, type KbFormat } from "@/src/lib/kb-text-format";
import { kbTextVersion } from "@/src/lib/kb-version";
import { useDocUndoRedo, type DocSnapshot } from "@/src/lib/use-doc-undo-redo";
import { useKbAutosave } from "@/src/hooks/useKbAutosave";
import { letterAt, screenSources, wordRange, type KbWordSpot } from "@/src/lib/kb-reading-marks";
import { buildKbReaderScript } from "@/src/lib/kb-reader-script";
import { extractLeadingMarkdownTitle } from "@/src/lib/kb-markdown-title";

/** Como Notion: algo más ancha que una carta (900 px, con 708 de texto) y sin bordes, sobre el fondo del documento. */
const SHEET = "mx-auto w-full max-w-[900px]";
const PAD = "px-[clamp(16px,4vw,20px)] @min-[700px]:px-16 @min-[860px]:px-24";
/** Atajos de la caja de Markdown. */
const SHORTCUTS: Record<string, KbFormat> = {
  b: { kind: "wrap", before: "**" },
  i: { kind: "wrap", before: "*" },
  k: { kind: "wrap", before: "[", after: "](https://)", placeholder: "texto del enlace" },
};

const SUPPORTS_FIELD_SIZING = typeof CSS !== "undefined" && CSS.supports("field-sizing", "content");

interface KbEditorProps {
  pageId: string;
  parentId: string | null;
  initialTitle: string;
  initialEmoji: string | null;
  initialIconColor: string | null;
  initialIconBg: string | null;
  initialContent: string;
  initialPublished: boolean;
  initialMarkdownTheme?: KbMarkdownThemeId | string | null;
  initialRelations: KbRelation[];
  initialUpdatedAt?: string;
  initialPendingSuggestions: number;
  /** Se abre para escribir (menú «Editar»). Una página vacía se abre así siempre. */
  startEditing: boolean;
  /** Palabra a la que ir al abrir para escribir. */
  startAt?: KbWordSpot | null;
  onTitleSaved: (title: string) => void;
  share: KbShareSummary;
  onShareChange: (shared: { isShared: boolean; sharesChildren: boolean }) => void;
  ancestors: KbBreadcrumb[];
  /** Cita de la que salió este documento. */
  appointmentId: string | null;
  isFolder?: boolean;
  folderStats?: KbFolderStats | null;
  folderChildren?: KbChildRow[];
  folderTree?: KbTreeNodeDto[];
}

/** Editor de una página o carpeta. Se monta con la página ya leída, nunca en el servidor. */
export default function KbEditor({
  pageId, parentId, initialTitle, initialEmoji, initialIconColor, initialIconBg, initialContent, initialPublished, initialMarkdownTheme,
  initialRelations, initialUpdatedAt, initialPendingSuggestions, startEditing, startAt = null, onTitleSaved, share, onShareChange, ancestors, appointmentId, isFolder = false,
  folderStats, folderChildren = [], folderTree = [],
}: KbEditorProps) {
  const kb = useOptionalKbContext();
  const { addToast } = useToast();
  const mod = useModKey();

  const [server] = useState<KbDocFields>(() => ({
    title: initialTitle,
    emoji: initialEmoji || "",
    iconColor: initialIconColor,
    iconBg: initialIconBg,
    content: initialContent,
    isPublished: initialPublished,
    markdownTheme: initialMarkdownTheme || DEFAULT_MARKDOWN_THEME,
  }));
  // Borrador de este equipo: se recupera solo si se escribió sobre el texto que hay ahora; si no, se pregunta.
  const [found] = useState(() => {
    const draft = isFolder ? null : loadKbDraft(pageId);
    if (!draft) return null;
    return { draft, decision: draftDecision(draft, { ...server, version: kbTextVersion(server), updatedAt: initialUpdatedAt }) };
  });
  const restored = found?.decision === "restore" ? found.draft : null;
  const start: KbDocFields = restored ?? server;
  const isNew = !isFolder && !start.content.trim();

  const [oldDraft, setOldDraft] = useState<KbDraft | null>(() => {
    if (found?.decision === "ask") return found.draft;
    const waiting = isFolder ? null : loadOldKbDraft(pageId);
    return waiting && !sameKbFields(waiting, server) ? waiting : null;
  });
  const [pendingSuggestions, setPendingSuggestions] = useState(initialPendingSuggestions);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [emoji, setEmoji] = useState(start.emoji);
  const [iconColor, setIconColor] = useState(start.iconColor);
  const [iconBg, setIconBg] = useState(start.iconBg);
  const [isPublished, setIsPublished] = useState(start.isPublished);
  const [markdownTheme, setMarkdownTheme] = useState(start.markdownTheme as KbMarkdownThemeId);
  const [mode, setMode] = useState<KbViewMode>(!isFolder && (startEditing || isNew || restored) ? "edit" : "preview");
  /** Escribir en Markdown, para lo que la hoja no sabe cambiar. */
  const [asMarkdown, setAsMarkdown] = useState(false);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [notionLoading, setNotionLoading] = useState(false);
  const [reader, setReader] = useState<KbReaderStart | null>(null);
  // Con un borrador recuperado el texto es otro, y esa palabra puede estar en otro sitio.
  const [goTo, setGoTo] = useState<KbWordSpot | null>(startEditing && !isFolder && !isNew && !restored ? startAt : null);

  const sheet = useKbSheet();
  const taRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const lastSelectionRef = useRef({ start: 0, end: 0, text: "" });
  const scrollRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const proseContainerRef = useRef<HTMLDivElement>(null);
  /** Tras Escape, el siguiente Tab sale del texto en vez de meter sangría. */
  const leaveWithTab = useRef(false);

  const getSelectionForHistory = useCallback(() => {
    const ta = taRef.current;
    if (ta && document.activeElement === ta) return { start: ta.selectionStart, end: ta.selectionEnd };
    return { start: lastSelectionRef.current.start, end: lastSelectionRef.current.end };
  }, []);
  const { content, title, setContent, setContentImmediate, setTitle, setDocImmediate, undo, redo } = useDocUndoRedo(start.content, start.title, {
    getSelection: getSelectionForHistory,
  });

  const fields = useMemo<KbDocFields>(
    () => ({ title, emoji, iconColor, iconBg, content, isPublished, markdownTheme }),
    [title, emoji, iconColor, iconBg, content, isPublished, markdownTheme],
  );
  const syncTree = kb?.syncTree;
  const onSaved = useCallback(
    (saved: KbDocFields) => {
      onTitleSaved(saved.title);
      void syncTree?.({
        type: "update",
        id: pageId,
        patch: { title: saved.title, emoji: saved.emoji || null, iconColor: saved.iconColor, iconBg: saved.iconBg },
      });
    },
    [onTitleSaved, pageId, syncTree],
  );
  const { state: saveState, draftKept, conflict, saveNow, adopt, settleConflict, takeTheirs } = useKbAutosave({
    pageId, isFolder, fields, server, serverUpdatedAt: initialUpdatedAt, onSaved,
  });

  const applyFields = useCallback(
    (next: KbDocFields) => {
      setEmoji(next.emoji);
      setIconColor(next.iconColor);
      setIconBg(next.iconBg);
      setIsPublished(next.isPublished);
      setMarkdownTheme(next.markdownTheme as KbMarkdownThemeId);
      setDocImmediate({ content: next.content, title: next.title });
    },
    [setDocImmediate],
  );

  // Al abrir: un borrador que ya está en el servidor sobra; uno recuperado se anuncia; una página vacía espera el título.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (found?.decision === "ask") saveOldKbDraft(pageId, found.draft);
    if (found?.decision === "restore") addToast("Recuperamos lo que no se había guardado", "info");
    if (isFolder) return;
    if (isNew) {
      titleRef.current?.focus({ preventScroll: true });
      if (server.title === "Sin título") titleRef.current?.select();
    } else if (startEditing && !goTo) {
      sheet.focus("start");
    }
    if (startEditing) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [addToast, found, goTo, isFolder, isNew, pageId, server.title, sheet, startEditing]);

  // Desde la presentación: la hoja se abre con la palabra elegida, lista para cambiarla.
  useEffect(() => {
    if (!goTo || mode !== "edit" || asMarkdown) return;
    const { lines } = buildKbReaderScript(title, content);
    const frame = requestAnimationFrame(() => {
      setGoTo(null);
      const root = bodyRef.current?.querySelector<HTMLElement>("[contenteditable=true]");
      if (lines[goTo.line]?.kind === "title") return titleRef.current?.focus();
      const range = root && wordRange(root, screenSources(lines), goTo);
      if (!root || !range) return sheet.focus("start");
      root.focus({ preventScroll: true });
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      const scroller = scrollRef.current;
      if (scroller) scroller.scrollBy({ top: range.getBoundingClientRect().top - scroller.getBoundingClientRect().top - scroller.clientHeight * 0.35 });
    });
    return () => cancelAnimationFrame(frame);
  }, [asMarkdown, content, goTo, mode, sheet, title]);

  // El nombre cambió desde el árbol o una lista: el servidor ya lo tiene.
  useEffect(() => {
    const onRenamed = (event: Event) => {
      const detail = (event as CustomEvent<KbRenamedDetail>).detail;
      if (detail.id !== pageId) return;
      adopt({ title: detail.title });
      setTitle(detail.title);
    };
    window.addEventListener(KB_RENAMED_EVENT, onRenamed);
    return () => window.removeEventListener(KB_RENAMED_EVENT, onRenamed);
  }, [adopt, pageId, setTitle]);

  // ─── Texto y selección ──────────────────────────────────────────────────────

  const syncSelection = useCallback(() => {
    const ta = taRef.current;
    if (!ta) return;
    lastSelectionRef.current = { start: ta.selectionStart, end: ta.selectionEnd, text: ta.value.slice(ta.selectionStart, ta.selectionEnd) };
  }, []);
  const readSelection = useCallback(() => {
    if (!asMarkdown) return sheet.readSelection();
    syncSelection();
    return { ...lastSelectionRef.current };
  }, [asMarkdown, sheet, syncSelection]);

  const select = useCallback(
    (from: number, to: number) => {
      requestAnimationFrame(() => {
        const ta = taRef.current;
        if (!ta) return;
        ta.focus({ preventScroll: true });
        ta.setSelectionRange(Math.min(from, ta.value.length), Math.min(to, ta.value.length));
        syncSelection();
      });
    },
    [syncSelection],
  );

  const format = useCallback(
    (kind: KbFormat) => {
      const ta = taRef.current;
      // Sin haber tocado el texto, el cursor de un campo recién abierto puede estar en cualquier sitio: se usa el último conocido.
      const { start: from, end: to } = ta && document.activeElement === ta ? { start: ta.selectionStart, end: ta.selectionEnd } : lastSelectionRef.current;
      const next = applyKbFormat(content, from, to, kind);
      setContentImmediate(next.value);
      select(next.start, next.end);
    },
    [content, select, setContentImmediate],
  );

  const insertAfter = useCallback(
    (text: string, pos: number) => {
      if (!text) return;
      setContentImmediate((prev) => {
        const at = Math.min(Math.max(0, pos), prev.length);
        return applyKbFormat(prev, at, at, { kind: "block", text }).value;
      });
    },
    [setContentImmediate],
  );

  const applyWithTitle = useCallback(
    (next: string) => {
      const extracted = extractLeadingMarkdownTitle(next);
      if (extracted) setDocImmediate({ content: extracted.contentWithoutTitle, title: extracted.title });
      else setContentImmediate(next);
    },
    [setContentImmediate, setDocImmediate],
  );

  // Pegar un documento entero al principio: su primer título pasa a ser el de la página.
  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = event.clipboardData.getData("text/plain");
    const ta = event.currentTarget;
    const before = content.slice(0, ta.selectionStart);
    if (!pasted || before.trim() !== "") return;
    const extracted = extractLeadingMarkdownTitle(before + pasted + content.slice(ta.selectionEnd));
    if (!extracted) return;
    event.preventDefault();
    setDocImmediate({ content: extracted.contentWithoutTitle, title: extracted.title });
    select(before.length, before.length);
  };

  const handleUndoRedo = useCallback(
    (event: React.KeyboardEvent): boolean => {
      if (!event.ctrlKey && !event.metaKey) return false;
      const key = event.key.toLowerCase();
      const isRedo = key === "y" || (key === "z" && event.shiftKey);
      if (!isRedo && key !== "z") return false;
      event.preventDefault();
      const snap: DocSnapshot | null = isRedo ? redo() : undo();
      if (snap?.selStart !== undefined && snap.selEnd !== undefined && document.activeElement === taRef.current) select(snap.selStart, snap.selEnd);
      return true;
    },
    [redo, select, undo],
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (handleUndoRedo(event)) return;
    if (event.ctrlKey || event.metaKey) {
      const shortcut = SHORTCUTS[event.key.toLowerCase()];
      if (shortcut) {
        event.preventDefault();
        format(shortcut);
      }
      return;
    }
    if (event.key === "Escape") {
      leaveWithTab.current = true;
      return;
    }
    if (event.key === "Tab" && !event.shiftKey && !leaveWithTab.current) {
      event.preventDefault();
      format({ kind: "insert", text: "  " });
      return;
    }
    if (event.key !== "Shift") leaveWithTab.current = false;
  };

  // ⌘S guarda ya, esté donde esté el foco.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveNow();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveNow]);

  // Navegadores sin `field-sizing`: el campo crece con el texto sin mover lo que se está leyendo.
  useLayoutEffect(() => {
    const ta = taRef.current;
    const scroller = scrollRef.current;
    if (SUPPORTS_FIELD_SIZING || !ta || !scroller || mode !== "edit") return;
    const top = scroller.scrollTop;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
    scroller.scrollTop = top;
  }, [asMarkdown, content, mode]);

  // ─── Acciones de la barra ───────────────────────────────────────────────────

  const changeMode = (next: KbViewMode) => {
    if (next === "edit") {
      setReviewOpen(false);
      setReader(null);
    }
    setAsMarkdown(false);
    setMode(next);
  };
  const editMarkdown = () => {
    setReviewOpen(false);
    setReader(null);
    setMode("edit");
    setAsMarkdown(true);
  };

  /** Leer en voz alta desde el texto elegido o, sin elegir nada, desde el principio. */
  const listen = () => {
    if (reader) return setReader(null);
    let start: KbReaderStart = {};
    if (mode === "edit") {
      const selection = readSelection();
      if (selection.text.trim()) start = { offset: selection.start };
      // La hoja da párrafos enteros: la frase se cuenta desde el principio de su bloque.
      const range = !asMarkdown && start.offset !== undefined && window.getSelection()?.rangeCount ? window.getSelection()!.getRangeAt(0) : null;
      const from = range && (range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement);
      const block = from?.closest<HTMLElement>("[contenteditable=true] > *");
      const letter = range && block ? letterAt(block, range.startContainer, range.startOffset) : null;
      if (letter !== null) start.letter = letter;
    } else {
      const selection = window.getSelection();
      const range = selection && !selection.isCollapsed ? selection.getRangeAt(0) : null;
      const letter = range && proseContainerRef.current ? letterAt(proseContainerRef.current, range.startContainer, range.startOffset) : null;
      if (letter !== null) start = { letter };
    }
    setAsMarkdown(false);
    setMode("preview");
    setReader(start);
  };
  const saveFromReader = async (next: string) => {
    const before = content;
    flushSync(() => setContentImmediate(next));
    if (await saveNow()) return { ok: true as const };
    const theirs = takeTheirs(before);
    if (theirs === "mine") {
      return { ok: false as const, applied: true as const, error: "Otra persona cambió este documento. Tu corrección está puesta en tu versión, sin guardar todavía: sal de la lectura y elige con cuál quedarte." };
    }
    if (theirs) {
      flushSync(() => setDocImmediate({ title: theirs.title, content: theirs.content }));
      return { ok: false as const, error: "Este documento cambió en otro sitio mientras lo leías. Ya tienes la versión nueva: vuelve a guardar para aplicar aquí tu cambio." };
    }
    // La corrección sigue escrita en el lector: el documento se queda como estaba para poder reintentar.
    flushSync(() => setContentImmediate(before));
    return { ok: false as const, error: "No se guardó el cambio. Lo que escribiste sigue aquí: vuelve a intentarlo." };
  };

  const downloadPdf = async () => {
    setPdfLoading(true);
    try {
      await renderPagesToPdf([{ title: title || "Sin título", content, markdownTheme }], `${slugifyPdfFilename(title || "documento")}.pdf`);
      addToast("PDF descargado", "success");
    } catch (error) {
      console.error("[KbEditor PDF]", error);
      addToast("No se generó el PDF", "error", { label: "Reintentar", onClick: () => void downloadPdf() });
    } finally {
      setPdfLoading(false);
    }
  };

  const sendNotion = async () => {
    setNotionLoading(true);
    // Notion recibe lo que hay en el servidor: primero se guarda lo que falte.
    const saved = await saveNow();
    const result = saved ? await sendToNotion("doc", pageId) : { ok: false, message: "No se envió a Notion: antes hay que guardar la página" };
    setNotionLoading(false);
    addToast(result.message, result.ok ? "success" : "error");
  };

  const restoreRevision = (revision: KbRevision) => {
    const previous = fields;
    applyFields({
      title: revision.title,
      emoji: revision.emoji ?? "",
      iconColor: revision.iconColor,
      iconBg: revision.iconBg,
      content: revision.content ?? "",
      markdownTheme: revision.markdownTheme || DEFAULT_MARKDOWN_THEME,
      // Volver a un texto anterior no cambia si la página está lista.
      isPublished,
    });
    setHistoryOpen(false);
    setMode("preview");
    addToast("Versión restaurada", "success", { label: "Deshacer", onClick: () => applyFields(previous) });
  };

  const recoverDraft = () => {
    if (!oldDraft) return;
    applyFields(oldDraft);
    clearOldKbDraft(pageId);
    setOldDraft(null);
    setMode("edit");
  };
  const discardDraft = () => {
    clearOldKbDraft(pageId);
    setOldDraft(null);
  };

  const keepTheirs = () => {
    if (!conflict) return;
    setDocImmediate({ title: conflict.title, content: conflict.content });
    settleConflict();
    addToast("Tienes la versión más reciente", "info", { label: "Volver a la mía", onClick: () => setDocImmediate({ title, content }) });
  };

  const handleContentPatched = useCallback(
    (next: string) => {
      adopt({ content: next });
      setContentImmediate(next);
    },
    [adopt, setContentImmediate],
  );

  const handleIconSelect = (selection: KbIconSelection) => {
    setEmoji(selection.emoji);
    setIconColor(selection.iconColor);
    setIconBg(selection.iconBg);
  };

  const theme = getMarkdownTheme(isFolder ? null : markdownTheme);
  const line = `color-mix(in srgb, ${theme.accent} 18%, transparent)`;
  const editing = mode === "edit";
  const deferredContent = useDeferredValue(content);
  const words = useMemo(() => kbWordCount(deferredContent), [deferredContent]);

  return (
    <div data-kb className="flex h-full min-w-0 w-full flex-col overflow-x-hidden">
      <KbEditorNavbar
        page={{ id: pageId, title: initialTitle, parentId, isFolder, childCount: isFolder ? folderChildren.length : undefined }}
        pageTitle={title}
        ancestors={ancestors}
        share={share}
        onShareChange={onShareChange}
        isReady={isPublished}
        onToggleReady={() => setIsPublished((value) => !value)}
        saveState={saveState}
        draftKept={draftKept}
        onRetrySave={() => void saveNow()}
        mode={mode}
        onModeChange={changeMode}
        asMarkdown={editing && asMarkdown}
        onEditMarkdown={editMarkdown}
        markdownTheme={markdownTheme}
        onMarkdownThemeChange={setMarkdownTheme}
        pendingSuggestions={pendingSuggestions}
        onOpenSuggestions={() => {
          setMode("preview");
          setReviewOpen(true);
        }}
        onDownloadPdf={() => void downloadPdf()}
        pdfLoading={pdfLoading}
        onOpenHistory={() => setHistoryOpen(true)}
        onSendToNotion={() => void sendNotion()}
        notionLoading={notionLoading}
        onListen={content.trim() ? listen : null}
        listening={reader !== null}
      />

      {reader && !isFolder && content.trim() && (
        <KbReaderBar
          doc={{ id: pageId, title, content }}
          start={reader}
          proseRef={proseContainerRef}
          scrollRef={scrollRef}
          onSave={saveFromReader}
          onNote={() => setPendingSuggestions((count) => count + 1)}
          onEditWord={(word) => {
            changeMode("edit");
            setGoTo(word);
          }}
          onClose={() => setReader(null)}
        />
      )}

      {oldDraft && (
        <Notice
          text={`En este equipo hay un borrador sin guardar${oldDraft.savedAt ? ` del ${new Date(oldDraft.savedAt).toLocaleString("es-MX", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}` : ""}, y la página cambió después.`}
          detail="Si lo recuperas, lo que hay ahora queda en el historial."
        >
          <Button size="sm" variant="secondary" onClick={recoverDraft}>Recuperar borrador</Button>
          <Button size="sm" variant="ghost" onClick={discardDraft}>Descartar</Button>
        </Notice>
      )}
      {conflict && (
        <Notice text="La página cambió en otro sitio mientras escribías. Tu texto no se ha guardado todavía." detail="Si guardas el tuyo, la otra versión queda en el historial.">
          <Button size="sm" onClick={settleConflict}>Guardar el mío</Button>
          <Button size="sm" variant="secondary" onClick={keepTheirs}>Usar la otra versión</Button>
        </Notice>
      )}

      {!isFolder && parentId === null && !editing && !conflict && !oldDraft && (
        <KbFolderHint page={{ id: pageId, title, parentId, isFolder }} content={content} saved={saveState !== "dirty" && saveState !== "saving" && saveState !== "error"} />
      )}

      {historyOpen && <KbRevisionHistoryPanel pageId={pageId} onClose={() => setHistoryOpen(false)} onRestore={restoreRevision} />}

      <div className="flex min-h-0 min-w-0 flex-1">
        <div
          ref={scrollRef}
          data-kb-scroll
          className={`crm-mobile-bottom-clearance min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain [&:has([data-kb-body]:focus)_[data-kb-toolbar]]:border-text-secondary-strong ${isFolder ? "bg-surface-elevated" : "bg-(--sheet-bg)"}`}
          style={{ overflowAnchor: "none", ...(isFolder ? {} : { ["--sheet-bg" as string]: theme.bg, color: theme.text }) }}
        >
          {isFolder ? (
            <KbFolderView
              folderId={pageId}
              title={title}
              emoji={emoji}
              iconColor={iconColor}
              iconBg={iconBg}
              folderStats={folderStats ?? null}
              childRows={folderChildren}
              tree={folderTree}
              isShared={share.isShared || Boolean(share.sharedBy || share.publicProject)}
              onTitleChange={setTitle}
              onIconChange={handleIconSelect}
            />
          ) : (
            <>
              {editing && !asMarkdown && <KbSheetToolbar sheet={sheet} />}
              {editing && asMarkdown && (
                <div className="sticky top-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-surface-elevated px-4 py-1.5 text-sm text-text-primary">
                  <p className="min-w-0 flex-1 basis-60">Estás editando el texto en Markdown.</p>
                  <Button size="sm" variant="secondary" onClick={() => setAsMarkdown(false)}>Volver al documento</Button>
                </div>
              )}
              {editing && <h1 className="sr-only">{title || "Sin título"}</h1>}
              <div className="@container relative">
                <KbOutline bodyRef={bodyRef} content={deferredContent} view={`${mode}-${asMarkdown}`} />
                <div className={SHEET}>
                  <div className={`${PAD} pt-6 md:pt-12`}>
                    {editing ? (
                      <button
                        type="button"
                        onClick={() => setIconPickerOpen(true)}
                        aria-label="Cambiar el icono de la página"
                        title="Cambiar el icono"
                        className="mb-2 flex size-11 items-center justify-center rounded-control outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-focus lg:size-11"
                      >
                        <PageIcon emoji={emoji} iconColor={iconColor} iconBg={iconBg} isFolder={false} size={28} block />
                      </button>
                    ) : (
                      <div className="mb-2 flex size-11 items-center justify-center" aria-hidden="true">
                        <PageIcon emoji={emoji} iconColor={iconColor} iconBg={iconBg} isFolder={false} size={28} block />
                      </div>
                    )}
                    {editing ? (
                      <KbTitleField
                        ref={titleRef}
                        value={title}
                        onChange={setTitle}
                        placeholder="Sin título"
                        label="Título de la página"
                        className="mb-3 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
                        onKeyDown={(event) => {
                          if (handleUndoRedo(event)) return;
                          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                            event.preventDefault();
                            if (!asMarkdown) return sheet.focus("start");
                            taRef.current?.focus({ preventScroll: true });
                            taRef.current?.setSelectionRange(0, 0);
                          }
                        }}
                      />
                    ) : (
                      <h1 className="mb-3 text-3xl! font-semibold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-4xl!" style={{ color: theme.text }}>{title || "Sin título"}</h1>
                    )}
                    <KbRelationsInline pageId={pageId} initialRelations={initialRelations} appointmentId={appointmentId} markdownTheme={markdownTheme} />
                    <div className="mt-4 border-b" style={{ borderColor: line }} />
                  </div>

                  <div ref={bodyRef} className={`${PAD} py-6 md:pb-12`}>
                    {editing && !asMarkdown && (
                      <KbSheet
                        sheet={sheet}
                        value={content}
                        onChange={setContent}
                        onTitle={setTitle}
                        theme={markdownTheme}
                        label="Texto de la página"
                        describedBy="kb-editor-help"
                        uploadTo={pageId}
                        rawNote="Esto se guarda tal cual. Para cambiarlo: Más acciones › Editar en Markdown."
                      />
                    )}
                    {editing && asMarkdown && (
                      <textarea
                        ref={taRef}
                        autoFocus
                        value={content}
                        onChange={(event) => setContent(event.target.value)}
                        onPaste={handlePaste}
                        onSelect={syncSelection}
                        onKeyDown={handleKeyDown}
                        onFocus={() => {
                          leaveWithTab.current = false;
                        }}
                        aria-label="Texto de la página en Markdown"
                        aria-describedby="kb-editor-help"
                        placeholder="Escribe aquí en Markdown"
                        className="block min-h-[50vh] w-full min-w-0 max-w-full resize-none border-none bg-transparent font-mono text-sm leading-7 outline-none placeholder:opacity-60"
                        style={{ color: theme.text, ...(SUPPORTS_FIELD_SIZING ? { fieldSizing: "content" as const } : {}) }}
                        spellCheck
                      />
                    )}
                    {!editing && content.trim() && (
                      <div ref={proseContainerRef}>
                        <KbMarkdown content={content} theme={markdownTheme} />
                      </div>
                    )}
                    {!editing && !content.trim() && (
                      <div className="py-6 text-sm">
                        <p className="mb-3 opacity-80">Esta página está vacía.</p>
                        <Button variant="secondary" onClick={() => changeMode("edit")}>Empezar a escribir</Button>
                      </div>
                    )}
                  </div>
                </div>

                {editing && (
                  <div className={`${SHEET} ${PAD}`}>
                    <KbEditorAiBar
                      content={content}
                      onReadSelection={readSelection}
                      onInsertAfter={insertAfter}
                      onSetContent={applyWithTitle}
                      onUndo={() => undo()}
                      theme={markdownTheme}
                      hint={asMarkdown ? "Elige una parte del texto para trabajar solo sobre ella." : "Elige una parte del texto para trabajar solo sobre ella. Se toman párrafos enteros."}
                      className="rounded-control border-x px-3"
                    />
                    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-xs">
                      <span className="tabular-nums">{words} {words === 1 ? "palabra" : "palabras"}</span>
                      <span id="kb-editor-help" className="max-lg:hidden">Se guarda solo · {mod}S guarda ya · Esc y Tab para salir del texto</span>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {!isFolder && reviewOpen && (
          <KbSuggestionsReviewSidebar
            pageId={pageId}
            onClose={() => setReviewOpen(false)}
            accentColor={theme.accent}
            markdownContent={content}
            proseContainerRef={proseContainerRef}
            onBeforeAccept={saveNow}
            onContentPatched={handleContentPatched}
            onPendingCountChange={setPendingSuggestions}
          />
        )}
      </div>

      {iconPickerOpen && (
        <KbIconPicker currentEmoji={emoji} currentIconColor={iconColor} currentIconBg={iconBg} onSelect={handleIconSelect} onClose={() => setIconPickerOpen(false)} />
      )}
    </div>
  );
}

function Notice({ text, detail, children }: { text: string; detail: string; children: React.ReactNode }) {
  return (
    <div role="alert" className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-warning-soft px-4 py-2.5 text-sm text-text-primary">
      <p className="min-w-0 flex-1 basis-72">
        <span className="font-medium">{text}</span> {detail}
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
