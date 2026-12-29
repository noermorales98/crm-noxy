"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import type { KbTreeNodeDto } from "@/src/components/kb/KbFolderView";
import type { KbReaderSave } from "@/src/components/kb/KbReaderControls";
import { KbReaderStage, type KbStagePart } from "@/src/components/kb/KbReaderStage";
import { Button } from "@/src/components/ui";
import { useToast } from "@/src/context/ToastContext";
import { useKbReader, type KbReaderDoc } from "@/src/hooks/useKbReader";
import { kbRequest } from "@/src/lib/kb-client";
import { flattenKbDocuments, type KbPdfDoc } from "@/src/lib/kb-pdf-tree";
import { buildKbReaderScript, relocateLine } from "@/src/lib/kb-reader-script";
import { formatWordSpot } from "@/src/lib/kb-reading-marks";
import { kbTextVersion } from "@/src/lib/kb-version";

type Found = { ok: true; index: number; doc: KbReaderDoc } | { ok: false; index: number; error: string } | null;

async function load({ id }: KbPdfDoc) {
  const result = await kbRequest<{ title: string; content: string | null }>(`/api/kb/${id}`, "No se abrió el documento");
  return result.ok ? { ok: true as const, doc: { id, title: result.data.title || "Sin título", content: result.data.content ?? "" } } : result;
}

/** El primer documento con texto desde ahí, hacia un lado; `null` si no queda ninguno. */
async function find(docs: KbPdfDoc[], from: number, side: -1 | 1): Promise<Found> {
  for (let index = from; index >= 0 && index < docs.length; index += side) {
    const result = await load(docs[index]);
    if (!result.ok) return { ok: false, index, error: result.error };
    if (result.doc.content.trim()) return { ok: true, index, doc: result.doc };
  }
  return null;
}

/** El botón «Escuchar» de una carpeta: abre la lectura cuando ya hay un documento que enseñar. */
export function useKbFolderReader(folderId: string, tree: KbTreeNodeDto[], hidden?: ReadonlySet<string>) {
  const { addToast } = useToast();
  const docs = useMemo(() => flattenKbDocuments(tree).filter((doc) => !hidden?.has(doc.id)), [hidden, tree]);
  const [opening, setOpening] = useState(false);
  const [first, setFirst] = useState<{ index: number; doc: KbReaderDoc } | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const open = async (button: HTMLElement) => {
    opener.current = button;
    setOpening(true);
    const found = await find(docs, 0, 1);
    setOpening(false);
    if (found?.ok) setFirst(found);
    else addToast(found ? found.error : "Los documentos de esta carpeta están vacíos", found ? "error" : "info");
  };
  const close = () => {
    flushSync(() => setFirst(null));
    // El botón estaba bloqueado al abrir, así que el foco no vuelve solo.
    opener.current?.focus();
  };
  return { docs, opening, first, open, close };
}

type Props = { folderId: string; title: string; docs: KbPdfDoc[]; first: { index: number; doc: KbReaderDoc }; onClose: () => void };

/** Leer una carpeta seguida, como un libro: cada documento es una parte. */
export function KbFolderReader({ folderId, title, docs, first, onClose }: Props) {
  const [{ index, doc }, setCurrent] = useState(first);
  const [state, setState] = useState<{ kind: "loading" } | { kind: "error"; text: string; retry: () => void; skip: (() => void) | null } | null>(null);
  /** Solo cuenta lo último que se pidió: elegir otra parte descarta la que se estaba abriendo. */
  const asked = useRef(0);
  useEffect(() => () => void asked.current++, []);

  const router = useRouter();
  const isLast = index === docs.length - 1;
  const reader = useKbReader({
    doc,
    spotKey: folderId,
    onFinish: () => {
      if (isLast) reader.clearSpot();
      else void open(index + 1, 1, { play: true });
    },
  });

  async function open(from: number, side: -1 | 1, { play, at, text }: { play: boolean; at?: "end" | number; text?: string }) {
    if (from < 0 || from >= docs.length) return;
    const mine = ++asked.current;
    reader.pause();
    setState({ kind: "loading" });
    const found = await find(docs, from, side);
    if (mine !== asked.current) return;
    setState(null);
    if (!found) return;
    if (!found.ok) {
      const after = found.index + side;
      return setState({
        kind: "error",
        text: found.error,
        retry: () => void open(found.index, side, { play, at, text }),
        skip: after >= 0 && after < docs.length ? () => void open(after, side, { play }) : null,
      });
    }
    // Volver a la parte abierta también la recarga: pudo cambiar.
    const { lines } = buildKbReaderScript(found.doc.title, found.doc.content);
    const near = at === "end" ? lines.length - 1 : (at ?? 0);
    const to = text === undefined ? near : Math.max(0, relocateLine(lines, text, near));
    if (found.doc.id === doc.id && found.doc.content === doc.content && found.doc.title === doc.title) {
      if (play) reader.play(to);
      else reader.go(to);
      return;
    }
    reader.plan({ at: to, play });
    setCurrent({ index: found.index, doc: found.doc });
  }

  const save: KbReaderSave = async (content) => {
    const result = await kbRequest(`/api/kb/${doc.id}`, "No se guardó el cambio", { method: "PATCH", body: { content, baseVersion: kbTextVersion(doc) } });
    if (result.ok) {
      flushSync(() => setCurrent({ index, doc: { ...doc, content } }));
      return { ok: true };
    }
    const current = result.status === 409 ? (result.body as { current?: { title: string; content: string } } | null)?.current : undefined;
    if (!current) return { ok: false, error: `${result.error}. Lo que escribiste sigue aquí.` };
    // La frase se busca en el texto nuevo, no por su número.
    reader.plan(null);
    flushSync(() => setCurrent({ index, doc: { id: doc.id, title: current.title, content: current.content } }));
    return { ok: false, error: "Este documento cambió en otro sitio mientras lo leías. Ya tienes la versión nueva: vuelve a guardar para aplicar aquí tu cambio." };
  };

  const parts: KbStagePart[] = docs.map(({ id, title: name, depth }, i) => ({
    key: id,
    title: i === index ? doc.title : name,
    level: depth + 1,
    current: i === index,
    onSelect: () => void open(i, 1, { play: reader.playing }),
  }));

  const resume = () => {
    const { spot } = reader;
    if (!spot) return;
    const to = docs.findIndex(({ id }) => id === spot.doc);
    reader.forgetSpot();
    if (to === index) reader.play(spot.at);
    else if (to !== -1) void open(to, 1, { play: true, at: spot.at, text: spot.text });
  };

  return (
    <KbReaderStage
      reader={reader}
      title={title}
      parts={parts}
      onSave={save}
      onFix={() => {
        // Lo que se corrige es la frase que se ve: si se estaba abriendo otro documento, se deja.
        asked.current++;
        setState(null);
      }}
      onResume={resume}
      onEditWord={(word) => {
        onClose();
        router.push(`/kb/${doc.id}?editar=1&palabra=${formatWordSpot(word)}`);
      }}
      edges={{ before: index > 0, after: !isLast }}
      onEdge={(side) => void open(index + side, side, { play: reader.playing, at: side === -1 ? "end" : 0 })}
      onClose={onClose}
      notice={
        state?.kind === "loading" ? (
          <p role="status">Abriendo el documento…</p>
        ) : state ? (
          <div role="alert" className="flex flex-wrap items-center justify-center gap-x-1 font-medium text-danger">
            {state.text}
            <Button size="sm" variant="link" onClick={state.retry}>Reintentar</Button>
            {state.skip && <Button size="sm" variant="ghost" onClick={state.skip}>Saltar este documento</Button>}
          </div>
        ) : null
      }
    />
  );
}
