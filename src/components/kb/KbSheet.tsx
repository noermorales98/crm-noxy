"use client";

import "prosemirror-view/style/prosemirror.css";
import "prosemirror-gapcursor/style/gapcursor.css";
import "./kb-sheet.css";

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  ChartColumnIcon, CheckListIcon, Flowchart01Icon, Heading01Icon, Heading02Icon, Heading03Icon, Image01Icon, LeftToRightListBulletIcon, LeftToRightListNumberIcon,
  MinusSignIcon, NoteIcon, QuoteDownIcon, SmileIcon, SourceCodeIcon, TableIcon, TextIcon,
} from "@hugeicons/core-free-icons";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { KbInlineIconDialog } from "@/src/components/kb/KbInlineIconDialog";
import { KbChartDialog, KbDiagramDialog } from "@/src/components/kb/KbVisualDialogs";
import { kbProseClass } from "@/src/components/kb/KbMarkdown";
import { kbNodeViews } from "@/src/components/kb/kb-sheet-nodes";
import { Button } from "@/src/components/ui";
import { useToast } from "@/src/context/ToastContext";
import { copyKbImageHere, uploadKbImage } from "@/src/lib/kb-client";
import { insertInline, removeLink, setLink } from "@/src/lib/kb-doc-commands";
import { isSafeKbUrl, kbSchema, normalizeKbUrl } from "@/src/lib/kb-doc-schema";
import type { KbInsertKey } from "@/src/lib/kb-doc-slash";
import { KB_IMAGE_ACCEPT, kbImageId } from "@/src/lib/kb-image";
import { getMarkdownTheme, themeCssVars, type KbMarkdownThemeTokens } from "@/src/lib/kb-markdown-themes";
import { KbSheetController } from "@/src/lib/kb-sheet";

export const useKbSheet = () => useState(() => new KbSheetController())[0];
export const useSheetState = (sheet: KbSheetController) => useSyncExternalStore(sheet.subscribe, sheet.getSnapshot, sheet.getSnapshot);

type Props = {
  sheet: KbSheetController;
  value: string;
  onChange: (markdown: string) => void;
  onTitle?: (title: string) => void;
  theme: string;
  label: string;
  describedBy?: string;
  /** Página a la que se suben las imágenes. Sin ella (quien edita por un enlace) solo se ponen por dirección. */
  uploadTo?: string;
  imageBase?: string;
  /** Qué hacer con un bloque que aquí no se puede cambiar. */
  rawNote: string;
};

/** La hoja: se escribe viendo el resultado, y se guarda como Markdown. */
export function KbSheet({ sheet, value, onChange, onTitle, theme, label, describedBy, uploadTo, imageBase, rawNote }: Props) {
  const { addToast } = useToast();
  const place = useRef<HTMLDivElement>(null);
  const listId = useId();
  const tokens = getMarkdownTheme(theme);
  const latest = useRef(value);

  useLayoutEffect(() => {
    latest.current = value;
    sheet.setOptions({
      label, describedBy, listId, onChange, onTitle,
      notify: (message) => addToast(message, "error"),
      images: uploadTo ? { upload: (file) => uploadKbImage(uploadTo, file), copyHere: (id) => copyKbImageHere(uploadTo, id) } : undefined,
      nodeViews: kbNodeViews({ theme: getMarkdownTheme(theme), imageBase, rawNote, editVisual: (pos) => sheet.editVisual(pos) }),
    });
    sheet.setValue(value);
  });
  // El tema cambia el dibujo de iconos y líneas: la hoja se vuelve a montar con él.
  useLayoutEffect(() => {
    sheet.mount(place.current!, latest.current);
    return () => sheet.destroy();
  }, [sheet, theme, imageBase]);

  return (
    <div className="kb-sheet">
      <div ref={place} className={kbProseClass(tokens)} style={themeCssVars(tokens) as CSSProperties} />
      <SlashMenu sheet={sheet} listId={listId} />
      <Dialogs sheet={sheet} canUpload={Boolean(uploadTo)} theme={tokens} />
    </div>
  );
}

export const INSERT_ICONS: Record<KbInsertKey, IconSvgElement> = {
  text: TextIcon, h1: Heading01Icon, h2: Heading02Icon, h3: Heading03Icon, bullet: LeftToRightListBulletIcon, ordered: LeftToRightListNumberIcon,
  task: CheckListIcon, table: TableIcon, image: Image01Icon, chart: ChartColumnIcon, callout: NoteIcon, diagram: Flowchart01Icon, quote: QuoteDownIcon, code: SourceCodeIcon, rule: MinusSignIcon, icon: SmileIcon,
};

/** Lista que se abre al escribir «/». El foco sigue en el texto; las flechas mueven la opción marcada. */
function SlashMenu({ sheet, listId }: { sheet: KbSheetController; listId: string }) {
  const { slash } = useSheetState(sheet);
  const ref = useRef<HTMLDivElement>(null);
  const from = slash?.from;
  const count = slash?.items.length;
  const current = slash?.items[slash.index].key;

  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu || from === undefined) return;
    const put = () => {
      if (!sheet.view) return;
      const at = sheet.view.coordsAtPos(from);
      const { offsetHeight: height, offsetWidth: width } = menu;
      const below = window.innerHeight - at.bottom;
      menu.style.top = `${below < height + 12 && at.top > below ? Math.max(8, at.top - height - 6) : at.bottom + 6}px`;
      menu.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - width - 8))}px`;
    };
    put();
    window.addEventListener("scroll", put, true);
    window.addEventListener("resize", put);
    return () => {
      window.removeEventListener("scroll", put, true);
      window.removeEventListener("resize", put);
    };
  }, [sheet, from, count]);
  useEffect(() => {
    ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [current]);

  if (!slash) return null;
  return createPortal(
    <div
      ref={ref}
      id={listId}
      role="listbox"
      aria-label="Insertar"
      className="crm-floating-menu fixed z-[70] max-h-[min(20rem,45dvh)] w-64 overflow-y-auto overscroll-contain rounded-surface border border-line bg-surface-elevated p-1"
    >
      {slash.items.map((item, index) => (
        <div
          key={item.key}
          id={`${listId}-${item.key}`}
          role="option"
          aria-selected={index === slash.index}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => sheet.chooseSlash(item)}
          className={`flex h-11 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-sm text-text-primary lg:h-10 ${index === slash.index ? "bg-nav-hover font-medium" : "hover:bg-nav-hover"}`}
        >
          <HugeiconsIcon icon={INSERT_ICONS[item.key]} size={16} className="shrink-0 text-text-secondary-strong" aria-hidden="true" />
          {item.label}
        </div>
      ))}
    </div>,
    document.body,
  );
}

function Dialogs({ sheet, canUpload, theme }: { sheet: KbSheetController; canUpload: boolean; theme: KbMarkdownThemeTokens }) {
  const { dialog } = useSheetState(sheet);
  if (dialog === "link") return <LinkDialog sheet={sheet} />;
  if (dialog === "image") return <ImageDialog sheet={sheet} canUpload={canUpload} />;
  if (dialog === "chart") return <KbChartDialog sheet={sheet} theme={theme} />;
  if (dialog === "diagram") return <KbDiagramDialog sheet={sheet} theme={theme} />;
  if (dialog === "icon") return <KbInlineIconDialog onClose={sheet.closeDialog} onInsert={(name) => sheet.run(insertInline(kbSchema.nodes.icon.create({ name })))} />;
  return null;
}

const FIELD = "mb-1 block text-sm font-medium";
const BAD_URL = "Esa dirección no se puede abrir. Escríbela como noxy.mx o https://noxy.mx";

function LinkDialog({ sheet }: { sheet: KbSheetController }) {
  const id = useId();
  const [current] = useState(() => sheet.getSnapshot().active.link);
  const [hasText] = useState(() => !sheet.view!.state.selection.empty || current !== null);
  const [url, setUrl] = useState(current?.href ?? "");
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!normalizeKbUrl(url)) return setBad(true);
    sheet.closeDialog();
    sheet.run(setLink(url, text));
  };
  return (
    <KbDialog
      open
      onClose={sheet.closeDialog}
      title={current ? "Editar enlace" : "Poner un enlace"}
      className="sm:max-w-md"
      footer={
        <>
          {current && <Button variant="ghost" onClick={() => { sheet.closeDialog(); sheet.run(removeLink); }}>Quitar enlace</Button>}
          {current && isSafeKbUrl(current.href) && <Button variant="secondary" onClick={() => window.open(current.href, "_blank", "noopener,noreferrer")}>Abrir</Button>}
          <Button type="submit" form={id}>{current ? "Guardar" : "Poner enlace"}</Button>
        </>
      }
    >
      <form id={id} onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor={`${id}-url`} className={FIELD}>Dirección</label>
          <input id={`${id}-url`} value={url} onChange={(event) => { setUrl(event.target.value); setBad(false); }} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="noxy.mx" aria-invalid={bad} aria-describedby={bad ? `${id}-bad` : undefined} className="crm-input w-full" />
          {bad && <p id={`${id}-bad`} role="alert" className="mt-1 text-sm text-danger">{BAD_URL}</p>}
        </div>
        {!hasText && (
          <div>
            <label htmlFor={`${id}-text`} className={FIELD}>Texto que se ve (opcional)</label>
            <input id={`${id}-text`} value={text} onChange={(event) => setText(event.target.value)} className="crm-input w-full" />
          </div>
        )}
      </form>
    </KbDialog>
  );
}

function ImageDialog({ sheet, canUpload }: { sheet: KbSheetController; canUpload: boolean }) {
  const id = useId();
  const [current] = useState(() => sheet.getSnapshot().active.image);
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState(current?.alt ?? "");
  const [bad, setBad] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (current) {
      sheet.closeDialog();
      sheet.run((state, dispatch) => {
        if (state.doc.nodeAt(current.pos)?.type !== kbSchema.nodes.image) return false;
        dispatch?.(state.tr.setNodeAttribute(current.pos, "alt", alt.trim()));
        return true;
      });
      return;
    }
    const src = normalizeKbUrl(url);
    if (!src || !(/^https?:\/\//i.test(src) || kbImageId(src))) return setBad(true);
    sheet.closeDialog();
    sheet.run(insertInline(kbSchema.nodes.image.create({ src, alt: alt.trim() })));
  };
  const pick = (files: FileList | null) => {
    if (!files?.length) return;
    sheet.closeDialog();
    sheet.addFiles([...files]);
    sheet.focus();
  };

  return (
    <KbDialog
      open
      onClose={sheet.closeDialog}
      title={current ? "Descripción de la imagen" : "Poner una imagen"}
      className="sm:max-w-md"
      footer={<Button type="submit" form={id}>{current ? "Guardar" : "Poner imagen"}</Button>}
    >
      {!current && canUpload && (
        <div className="mb-5 border-b border-line pb-5">
          <input ref={file} type="file" accept={KB_IMAGE_ACCEPT} multiple hidden onChange={(event) => pick(event.target.files)} />
          <Button variant="secondary" className="w-full" onClick={() => file.current?.click()}>Elegir una imagen de este equipo</Button>
          <p className="mt-2 text-sm text-text-secondary">PNG, JPG, WebP o GIF, hasta 4 MB. También puedes arrastrarla o pegarla en el texto.</p>
        </div>
      )}
      <form id={id} onSubmit={save} className="space-y-4">
        {!current && (
          <div>
            <label htmlFor={`${id}-url`} className={FIELD}>{canUpload ? "O su dirección en internet" : "Dirección en internet"}</label>
            <input id={`${id}-url`} value={url} onChange={(event) => { setUrl(event.target.value); setBad(false); }} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="https://" aria-invalid={bad} aria-describedby={bad ? `${id}-bad` : undefined} className="crm-input w-full" />
            {bad && <p id={`${id}-bad`} role="alert" className="mt-1 text-sm text-danger">Escribe la dirección completa de una imagen, con https://</p>}
          </div>
        )}
        <div>
          <label htmlFor={`${id}-alt`} className={FIELD}>Descripción (opcional)</label>
          <input id={`${id}-alt`} value={alt} onChange={(event) => setAlt(event.target.value)} aria-describedby={`${id}-why`} className="crm-input w-full" />
          <p id={`${id}-why`} className="mt-1 text-sm text-text-secondary">La oye quien no puede ver la imagen.</p>
        </div>
      </form>
    </KbDialog>
  );
}
