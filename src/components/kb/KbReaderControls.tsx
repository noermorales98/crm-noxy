"use client";

import { useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { NextIcon, PauseIcon, PlayIcon, PreviousIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/src/components/ui";
import { cn } from "@/src/components/ui/cn";
import { READER_RATES, type KbReader } from "@/src/hooks/useKbReader";
import { kbRequest } from "@/src/lib/kb-client";
import { changeKbReaderLine, lineAnchor, relocateLine } from "@/src/lib/kb-reader-script";
import { kbTextVersion } from "@/src/lib/kb-version";

export const READER_ICON_BUTTON =
  "crm-press flex size-11 shrink-0 items-center justify-center rounded-control text-text-primary outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-40 lg:size-10";
const SELECT =
  "h-11 min-w-0 cursor-pointer rounded-control border border-line bg-surface-elevated px-2 text-sm text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-focus lg:h-10";

const PROBLEMS: Record<NonNullable<KbReader["problem"]>, string> = {
  missing: "Este navegador no tiene voces en español. Puedes avanzar con Anterior y Siguiente.",
  silent: "La voz no está sonando. Sube el volumen, prueba con otra voz o abre el CRM en Chrome o Safari.",
  failed: "La voz no respondió. Vuelve a intentarlo o prueba con otra.",
};

export type KbReaderEdges = { before: boolean; after: boolean };

/** Anterior, leer o pausar, y siguiente. `onEdge`: al salirse por un lado, en una carpeta, se pasa de documento. */
export function KbReaderTransport({ reader, edges, onEdge, playRef }: { reader: KbReader; edges?: KbReaderEdges; onEdge?: (side: -1 | 1) => void; playRef?: React.Ref<HTMLButtonElement> }) {
  const { at, playing, script } = reader;
  const last = script.lines.length - 1;
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button type="button" className={READER_ICON_BUTTON} aria-label="Frase anterior" title="Frase anterior" disabled={at <= 0 && !edges?.before} onClick={() => (at > 0 ? reader.go(at - 1) : onEdge?.(-1))}>
        <HugeiconsIcon icon={PreviousIcon} size={18} aria-hidden="true" />
      </button>
      <Button ref={playRef} disabled={reader.problem === "missing" || last < 0} onClick={() => (playing ? reader.pause() : reader.play())} className="w-28">
        <HugeiconsIcon icon={playing ? PauseIcon : PlayIcon} size={16} aria-hidden="true" /> {playing ? "Pausar" : "Leer"}
      </Button>
      <button type="button" className={READER_ICON_BUTTON} aria-label="Frase siguiente" title="Frase siguiente" disabled={at >= last && !edges?.after} onClick={() => (at < last ? reader.go(at + 1) : onEdge?.(1))}>
        <HugeiconsIcon icon={NextIcon} size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export function KbReaderVoice({ reader, className }: { reader: KbReader; className?: string }) {
  const { voices, voice, prefs, setPrefs } = reader;
  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      <select aria-label="Voz" className={`${SELECT} w-44 flex-1`} value={voice?.voiceURI ?? ""} disabled={voices.length === 0} onChange={(event) => setPrefs({ voice: event.target.value })}>
        {voices.length === 0 && <option value="">{reader.problem === "missing" ? "Sin voces en español" : "Buscando voces…"}</option>}
        {voices.map((item) => (
          // Una voz que no está en el equipo recibe el texto por internet: se dice antes de elegirla.
          <option key={item.voiceURI} value={item.voiceURI}>{item.name}{item.localService ? "" : " (envía el texto por internet)"}</option>
        ))}
      </select>
      <select aria-label="Velocidad" className={SELECT} value={prefs.rate} onChange={(event) => setPrefs({ rate: Number(event.target.value) })}>
        {READER_RATES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </div>
  );
}

/** Lo que hay que saber ahora: la voz no suena, o se puede seguir donde se dejó. */
export function KbReaderMessage({ reader, onResume, className }: { reader: KbReader; onResume: () => void; className?: string }) {
  return (
    <div role="status" className={cn("text-sm", className)}>
      {reader.problem ? (
        <p className="font-medium text-danger">{PROBLEMS[reader.problem]}</p>
      ) : reader.spot ? (
        <p className="flex flex-wrap items-center gap-x-1 text-text-secondary-strong">
          La última vez te quedaste en otro punto.
          <Button size="sm" variant="link" onClick={onResume}>Seguir desde ahí</Button>
          <Button size="sm" variant="ghost" onClick={reader.forgetSpot}>No, gracias</Button>
        </p>
      ) : null}
    </div>
  );
}

export type KbReaderSave = (content: string) => Promise<{ ok: true } | { ok: false; error: string }>;

/** Corregir la frase en la que se paró: cambiar su texto, dejar una nota, o las dos cosas. */
export function KbReaderFix({ reader, onSave, onNote, onDone, onCancel }: { reader: KbReader; onSave: KbReaderSave; onNote?: () => void; onDone: () => void; onCancel: () => void }) {
  // La frase no cambia mientras se corrige: la lectura está en pausa.
  const [line] = useState(reader.line);
  const [text, setText] = useState(line?.text ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; asNote?: boolean } | null>(null);
  /** El texto ya se cambió y solo falta la nota: reintentar no lo cambia otra vez. */
  const saved = useRef<{ text: string; content: string } | null>(null);
  if (!line) return null;

  const wanted = text.trim();
  const editable = line.editable;
  const changes = editable && wanted !== line.text;
  const removes = changes && !wanted;

  const save = async () => {
    setBusy(true);
    setError(null);
    let { content } = reader.doc;
    if (changes && saved.current?.text !== wanted) {
      // El documento pudo cambiar desde que se abrió la corrección: se busca la frase en el texto de ahora.
      const { lines } = reader.script;
      const now = lines[relocateLine(lines, saved.current?.text ?? line.text, reader.at)] ?? line;
      const done = changeKbReaderLine(content, now, wanted);
      if (!done.ok) {
        setBusy(false);
        return setError({ text: `${done.reason}.`, asNote: true });
      }
      // Se sigue en el mismo sitio, aunque haya otra frase igual más adelante.
      reader.plan({ at: reader.at, play: false });
      const result = await onSave(done.content);
      if (!result.ok) {
        setBusy(false);
        return setError({ text: result.error });
      }
      content = done.content;
      saved.current = { text: wanted, content };
    } else if (saved.current) content = saved.current.content;

    if (note.trim()) {
      const about = line.kind === "title" || line.kind === "figure" || removes ? null : changes ? wanted : line.source;
      const result = await kbRequest(`/api/kb/${reader.doc.id}/suggestions`, "No se guardó la nota", {
        method: "POST",
        body: { text: about, startOffset: about ? lineAnchor(content, { ...line, source: about }) : null, version: kbTextVersion({ title: "", content }), comment: note.trim() },
      });
      if (!result.ok) {
        setBusy(false);
        return setError({ text: `${saved.current ? "El cambio de texto ya está guardado, pero no la nota" : result.error}. Lo que escribiste sigue aquí: vuelve a intentarlo.` });
      }
      onNote?.();
    }
    onDone();
  };

  return (
    <form
      className="flex flex-col gap-4 text-text-primary"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {editable ? (
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Texto de la frase
          <textarea autoFocus value={text} readOnly={busy} onChange={(event) => setText(event.target.value)} rows={5} className="crm-input resize-y text-base! font-normal" />
        </label>
      ) : (
        <p className="text-sm text-text-secondary-strong">
          {line.kind === "title" ? "El nombre del documento se cambia desde el editor." : "Las tablas y las figuras se cambian desde el editor."} Aquí puedes dejar una nota.
        </p>
      )}
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Nota para revisar después
        <textarea autoFocus={!editable} value={note} readOnly={busy} onChange={(event) => setNote(event.target.value)} rows={3} aria-describedby="kb-reader-note" placeholder="Lo que pide el cliente" className="crm-input resize-y text-base! font-normal" />
        <span id="kb-reader-note" className="text-xs font-normal text-text-secondary-strong">Queda en Sugerencias. También la ve quien tenga un enlace para comentar este documento.</span>
      </label>
      {error && (
        <div role="alert" className="text-sm font-medium text-danger">
          {error.text}
          {error.asNote && editable && (
            <Button
              size="sm"
              variant="link"
              onClick={() => {
                setNote((before) => [before.trim(), wanted ? `Cambiar por: «${wanted}»` : "Quitar esta frase"].filter(Boolean).join("\n"));
                setText(line.text);
                setError(null);
              }}
            >
              Dejarlo como nota
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy} disabled={!changes && !note.trim()}>{removes ? "Quitar la frase y seguir" : "Guardar y seguir"}</Button>
        <Button variant="ghost" disabled={busy} onClick={onCancel}>Cancelar</Button>
      </div>
    </form>
  );
}
