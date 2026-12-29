"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createKbPlayer, readSpot, spanishVoices, type KbPlayerState, type KbReaderSpot, type KbSpeaker } from "@/src/lib/kb-reader-player";
import { buildKbReaderScript, relocateLine, type KbReaderScript } from "@/src/lib/kb-reader-script";

export type KbReaderDoc = { id: string; title: string; content: string };

const PREFS_KEY = "kb-reader-prefs";
export type KbReaderPrefs = { voice: string | null; rate: number; size: number };
export const READER_RATES = [
  { value: 0.8, label: "Lenta" },
  { value: 1, label: "Normal" },
  { value: 1.2, label: "Rápida" },
  { value: 1.5, label: "Muy rápida" },
];
export const READER_SIZE = { min: 0.6, max: 1.6, step: 0.1 };

function store(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sin sitio donde guardar, dura lo que dure la página.
  }
}
function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function loadPrefs(): KbReaderPrefs {
  let saved: Partial<KbReaderPrefs> = {};
  try {
    saved = (JSON.parse(stored(PREFS_KEY) ?? "{}") as Partial<KbReaderPrefs> | null) ?? {};
  } catch {
    // Preferencias ilegibles: se empieza con las de siempre.
  }
  return {
    voice: typeof saved.voice === "string" ? saved.voice : null,
    rate: READER_RATES.some(({ value }) => value === saved.rate) ? saved.rate! : 1,
    size: typeof saved.size === "number" && saved.size >= READER_SIZE.min && saved.size <= READER_SIZE.max ? saved.size : 1,
  };
}

const synth = () => (typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null);

/** La voz del navegador. Guarda la frase en curso: algunos navegadores olvidan avisar de que acabó si nadie la sujeta. */
function browserSpeaker(settings: { voice: SpeechSynthesisVoice | null; rate: number }): KbSpeaker {
  let current: SpeechSynthesisUtterance | null = null;
  return {
    speak(text, on) {
      const voices = synth();
      if (!voices) return on.fail();
      current = new SpeechSynthesisUtterance(text);
      if (settings.voice) current.voice = settings.voice;
      current.lang = settings.voice?.lang ?? "es-MX";
      current.rate = settings.rate;
      current.onboundary = (event) => {
        if (event.name !== "sentence") on.word(event.charIndex);
      };
      current.onend = () => on.end();
      current.onerror = () => on.fail();
      voices.resume();
      voices.speak(current);
    },
    stop() {
      current = null;
      synth()?.cancel();
    },
  };
}

function useSpanishVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => spanishVoices(synth()?.getVoices() ?? []));
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const read = () => setVoices(spanishVoices(synth()?.getVoices() ?? []));
    synth()?.addEventListener("voiceschanged", read);
    // La lista puede llegar tarde: hasta entonces no se dice que no hay voces.
    const timer = setTimeout(() => {
      read();
      setWaited(true);
    }, 2_000);
    return () => {
      synth()?.removeEventListener("voiceschanged", read);
      clearTimeout(timer);
    };
  }, []);
  return { voices, missing: waited && voices.length === 0 };
}

type Options = {
  doc: KbReaderDoc;
  /** Con qué nombre se recuerda dónde se dejó: el documento o la carpeta. */
  spotKey: string;
  onFinish?: () => void;
  /** Al abrir, espera en esta frase; suena cuando se pulsa «Leer». Sin él, espera en la primera. */
  begin?: (script: KbReaderScript) => number;
};

/** Lectura en voz alta de un documento: su guion, la frase que suena, las voces y dónde se dejó. La pantalla la pone quien lo usa. */
export function useKbReader({ doc, spotKey, onFinish, begin }: Options) {
  const script = useMemo(() => buildKbReaderScript(doc.title, doc.content), [doc.title, doc.content]);
  const { voices, missing } = useSpanishVoices();
  const [prefs, setPrefsState] = useState(loadPrefs);
  const voice = voices.find((item) => item.voiceURI === prefs.voice) ?? voices[0] ?? null;

  const [state, setState] = useState<KbPlayerState>({ at: 0, playing: false, word: null, problem: null });
  const [{ player, settings }] = useState(() => {
    const own: { voice: SpeechSynthesisVoice | null; rate: number; finish?: () => void; heard?: (state: KbPlayerState) => void } = { voice: null, rate: 1 };
    return { settings: own, player: createKbPlayer({ speaker: browserSpeaker(own), onChange: (next) => { setState(next); own.heard?.(next); }, onFinish: () => own.finish?.() }) };
  });
  const key = `kb-reader:${spotKey}`;
  const [spot, setSpot] = useState<KbReaderSpot | null>(() => readSpot(stored(key)));
  const heard = useRef(0);
  useLayoutEffect(() => {
    Object.assign(settings, {
      voice,
      rate: prefs.rate,
      finish: onFinish,
      /** Cada frase que empieza a sonar. */
      heard: (next: KbPlayerState) => {
        const text = script.lines[next.at]?.text;
        if (!next.playing || next.word !== null || text === undefined) return;
        heard.current++;
        // Mientras se ofrece seguir, no se pisa ese punto; tras un rato leyendo, ya no interesa.
        if (!spot) store(key, { doc: doc.id, at: next.at, text } satisfies KbReaderSpot);
        else if (heard.current > 10) setSpot(null);
      },
    });
  });

  // ─── Texto nuevo: otro documento, o el mismo corregido ─────────────────────
  const shown = useRef<{ id: string; text: string | undefined } | null>(null);
  const [first] = useState(() => ({ script, begin }));
  const waiting = useRef<{ at: number; play: boolean } | null>(null);
  useLayoutEffect(() => {
    const { at } = player.state();
    const before = shown.current;
    const same = before?.id === doc.id;
    const moved = same && before.text !== undefined && script.lines[at]?.text !== before.text ? relocateLine(script.lines, before.text, at) : -1;
    const plan = waiting.current ?? (first.begin && first.script === script ? { at: first.begin(script), play: false } : null);
    waiting.current = null;
    player.setLines(script.lines, plan?.at ?? (moved !== -1 ? moved : same ? at : 0));
    if (plan?.play) player.play();
  }, [doc.id, first, player, script]);
  const at = Math.min(state.at, Math.max(0, script.lines.length - 1));
  const line = script.lines.at(at) ?? null;
  useLayoutEffect(() => {
    shown.current = { id: doc.id, text: line?.text };
  }, [doc.id, line]);

  useEffect(() => () => player.dispose(), [player]);
  // Al cerrar o recargar la pestaña, la voz del navegador seguiría hablando sola.
  useEffect(() => {
    const quiet = () => player.pause();
    window.addEventListener("pagehide", quiet);
    return () => window.removeEventListener("pagehide", quiet);
  }, [player]);
  useEffect(() => {
    if (missing) player.pause();
  }, [missing, player]);

  const setPrefs = useCallback(
    (patch: Partial<KbReaderPrefs>) => {
      setPrefsState((before) => {
        const next = { ...before, ...patch };
        store(PREFS_KEY, next);
        return next;
      });
    },
    [],
  );
  const voiceKey = `${voice?.voiceURI}-${prefs.rate}`;
  const usedVoice = useRef(voiceKey);
  useEffect(() => {
    if (usedVoice.current === voiceKey) return;
    usedVoice.current = voiceKey;
    player.refresh();
  }, [player, voiceKey]);

  // ─── Donde se dejó ──────────────────────────────────────────────────────────
  const spotLine = !spot ? -1 : spot.doc !== doc.id ? spot.at : script.lines[spot.at]?.text === spot.text ? spot.at : relocateLine(script.lines, spot.text, spot.at);

  return {
    doc,
    script,
    line,
    at,
    playing: state.playing,
    word: state.word,
    problem: missing ? ("missing" as const) : state.problem,
    voices,
    voice,
    prefs,
    setPrefs,
    /** Punto donde se dejó la última vez, si todavía existe. */
    spot: spot && spotLine > 0 && (spot.doc !== doc.id || Math.abs(spotLine - at) > 1) ? { ...spot, at: spotLine } : null,
    forgetSpot: useCallback(() => setSpot(null), []),
    clearSpot: useCallback(() => store(key, null), [key]),
    play: useCallback((from?: number) => { if (!missing) player.play(from); }, [missing, player]),
    pause: player.pause,
    go: useCallback((to: number) => player.go(to), [player]),
    /** Dónde seguir en cuanto llegue el siguiente texto. */
    plan: useCallback((next: { at: number; play: boolean } | null) => { waiting.current = next; }, []),
  };
}
export type KbReader = ReturnType<typeof useKbReader>;
