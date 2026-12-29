"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { kbRequest } from "@/src/lib/kb-client";
import { clearKbDraft, sameKbFields, saveKbDraft, type KbDocFields } from "@/src/lib/kb-draft";
import { kbTextVersion } from "@/src/lib/kb-version";

export type KbSaveState = "idle" | "dirty" | "saving" | "saved" | "error" | "conflict";
export type KbConflict = { title: string; content: string; version: string };

const DRAFT_MS = 400;
const SAVE_MS = 1200;

type Options = {
  pageId: string;
  isFolder: boolean;
  /** Lo que hay en pantalla. */
  fields: KbDocFields;
  /** Lo que había en el servidor al abrir. */
  server: KbDocFields;
  serverUpdatedAt?: string;
  onSaved?: (fields: KbDocFields) => void;
};

/**
 * Guardado solo de una página de Docs.
 * - Solo envía si algo cambió respecto a lo último guardado: abrir una página nunca la guarda.
 * - Un guardado cada vez; lo escrito mientras tanto sale en el siguiente.
 * - Cada envío lleva la huella del texto que sustituye. Si el servidor tiene otro, para y avisa (`conflict`).
 * - Con cambios sin guardar hay copia en este equipo; se borra al guardar.
 */
export function useKbAutosave({ pageId, isFolder, fields, server, serverUpdatedAt, onSaved }: Options) {
  const [saved, setSavedState] = useState(server);
  const [state, setState] = useState<KbSaveState>("idle");
  const [draftKept, setDraftKept] = useState(false);
  const [conflict, setConflict] = useState<KbConflict | null>(null);

  const savedRef = useRef(server);
  /** Huella del texto que tiene el servidor: la que devolvió al guardar, o la calculada aquí. */
  const baseRef = useRef<string>("");
  const latestRef = useRef(fields);
  const conflictRef = useRef(false);
  const theirsRef = useRef<KbConflict | null>(null);
  const onSavedRef = useRef(onSaved);
  const running = useRef<Promise<boolean> | null>(null);
  const queued = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useLayoutEffect(() => {
    if (!baseRef.current) baseRef.current = kbTextVersion(savedRef.current);
    latestRef.current = fields;
    onSavedRef.current = onSaved;
  });

  const setSaved = useCallback((next: KbDocFields) => {
    savedRef.current = next;
    setSavedState(next);
  }, []);

  const writeDraft = useCallback(() => {
    if (isFolder || sameKbFields(latestRef.current, savedRef.current)) return;
    const kept = saveKbDraft(pageId, {
      ...latestRef.current,
      savedAt: Date.now(),
      serverUpdatedAt: serverUpdatedAt ?? "",
      baseVersion: baseRef.current,
    });
    setDraftKept(kept);
  }, [isFolder, pageId, serverUpdatedAt]);

  const run = useCallback((): Promise<boolean> => {
    if (running.current) {
      queued.current = true;
      return running.current;
    }
    const work = async () => {
      do {
        queued.current = false;
        const data = latestRef.current;
        if (conflictRef.current) return false;
        if (sameKbFields(data, savedRef.current)) return true;
        setState("saving");
        // Solo lo que cambió: así no se pisa el icono, el tema o la marca «Lista» que puso otra persona.
        const before = savedRef.current;
        const changed: Record<string, unknown> = Object.fromEntries(
          Object.entries(data).filter(([key, value]) => value !== before[key as keyof KbDocFields]),
        );
        if ("emoji" in changed) changed.emoji = data.emoji || null;
        if (isFolder) {
          delete changed.content;
          delete changed.markdownTheme;
        }
        const result = await kbRequest<{ ok: true; version?: string | null }>(`/api/kb/${pageId}`, "No se guardó", {
          method: "PATCH",
          body: { ...changed, baseVersion: baseRef.current },
        });
        if (!result.ok) {
          const current = result.status === 409 ? (result.body as { current?: KbConflict } | null)?.current : undefined;
          if (current) {
            conflictRef.current = true;
            theirsRef.current = current;
            setConflict(current);
          }
          setState(current ? "conflict" : "error");
          return false;
        }
        setSaved(data);
        baseRef.current = result.data?.version ?? kbTextVersion(data);
        setState("saved");
        onSavedRef.current?.(data);
      } while (queued.current);
      return true;
    };
    running.current = work().finally(() => {
      running.current = null;
    });
    return running.current;
  }, [isFolder, pageId, setSaved]);

  const dirty = !sameKbFields(fields, saved);

  useEffect(() => {
    if (!dirty) return;
    draftTimer.current = setTimeout(writeDraft, DRAFT_MS);
    // Con un choque sin resolver no se envía nada, pero la copia de este equipo sigue al día.
    if (!conflict) saveTimer.current = setTimeout(() => void run(), SAVE_MS);
    return () => {
      if (draftTimer.current) clearTimeout(draftTimer.current);
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
    // `fields` entra por sus valores: el objeto se crea en cada render.
  }, [dirty, conflict, run, writeDraft, fields.title, fields.emoji, fields.iconColor, fields.iconBg, fields.content, fields.isPublished, fields.markdownTheme]);

  // En pantalla hay lo mismo que en el servidor (se guardó o se deshizo el cambio): la copia sobra y no debe volver.
  useEffect(() => {
    if (dirty) return;
    clearKbDraft(pageId);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- refleja el borrado de la copia guardada en el navegador.
    setDraftKept(false);
  }, [dirty, pageId]);

  // Al salir de la página dentro del CRM, lo que faltaba se guarda en el momento.
  useEffect(
    () => () => {
      if (sameKbFields(latestRef.current, savedRef.current)) return;
      writeDraft();
      if (conflictRef.current) return;
      void run().then((ok) => {
        if (ok && sameKbFields(latestRef.current, savedRef.current)) clearKbDraft(pageId);
      });
    },
    [pageId, run, writeDraft],
  );

  useEffect(() => {
    const retry = () => {
      if (!sameKbFields(latestRef.current, savedRef.current)) void run();
    };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [run]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      writeDraft();
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, writeDraft]);

  /** El servidor ya tiene esto (se aceptó una sugerencia, se renombró desde el árbol…): no hay que enviarlo. */
  const adopt = useCallback(
    (patch: Partial<KbDocFields>) => {
      const next = { ...savedRef.current, ...patch };
      setSaved(next);
      baseRef.current = kbTextVersion(next);
    },
    [setSaved],
  );

  /** Sale del aviso de choque. Lo de la otra persona pasa a ser la base; si queda algo distinto en pantalla, se guarda encima. */
  const settleConflict = useCallback(() => {
    if (!conflict) return;
    conflictRef.current = false;
    theirsRef.current = null;
    adopt({ title: conflict.title, content: conflict.content });
    setConflict(null);
    setState("dirty");
  }, [adopt, conflict]);

  /**
   * El choque lo provocó un solo cambio, y `content` es el texto de antes: si no había nada más sin guardar, se toma la
   * versión de la otra persona para volver a aplicarlo encima. `mine`: había más cambios, y decide quien escribe.
   */
  const takeTheirs = useCallback(
    (content: string): KbConflict | "mine" | null => {
      const theirs = theirsRef.current;
      if (!theirs) return null;
      if (!sameKbFields({ ...latestRef.current, content }, savedRef.current)) return "mine";
      conflictRef.current = false;
      theirsRef.current = null;
      adopt({ title: theirs.title, content: theirs.content });
      setConflict(null);
      setState("saved");
      return theirs;
    },
    [adopt],
  );

  const shown: KbSaveState = state === "saving" || state === "conflict" || state === "error" ? (dirty ? state : "saved") : dirty ? "dirty" : state === "dirty" ? "idle" : state;

  return { state: shown, dirty, draftKept, conflict, saveNow: run, adopt, settleConflict, takeTheirs, serverFields: saved };
}
