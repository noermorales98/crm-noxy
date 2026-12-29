/** El ritmo de una lectura en voz alta: qué frase suena, pausa, avance y fallos. La voz y el reloj entran por fuera. */
export type KbSpeaker = {
  speak(text: string, on: { word(at: number): void; end(): void; fail(): void }): void;
  stop(): void;
};
export type KbPlayerState = {
  at: number;
  playing: boolean;
  /** Letra donde empieza la palabra que suena, si la voz lo dice. */
  word: number | null;
  /** `silent`: la voz termina sin tiempo de haber sonado. `failed`: da error o no contesta. */
  problem: "silent" | "failed" | null;
};
type Line = { say: string; kind: string };
type Options = {
  speaker: KbSpeaker;
  onChange(state: KbPlayerState): void;
  /** Se terminó la última frase. */
  onFinish(): void;
  wait?: (run: () => void, ms: number) => () => void;
  now?: () => number;
};

const GAP = { title: 700, heading: 600, figure: 400, row: 350, text: 250 } as Record<string, number>;
/** Lo que se queda en pantalla lo que no se dice. */
const SHOW = { figure: 4_000, other: 1_200 };
/** Nadie lee tan deprisa: la voz más rápida ronda los 30 ms por letra. */
const SILENT_MS_PER_LETTER = 8;
/** Lo más que puede tardar una frase, con la voz lenta y por internet. */
const longest = (text: string) => 10_000 + text.length * 250;

const timeout = (run: () => void, ms: number) => {
  const id = setTimeout(run, ms);
  return () => clearTimeout(id);
};

export type KbPlayer = ReturnType<typeof createKbPlayer>;
export function createKbPlayer({ speaker, onChange, onFinish, wait = timeout, now = () => performance.now() }: Options) {
  let lines: readonly Line[] = [];
  let state: KbPlayerState = { at: 0, playing: false, word: null, problem: null };
  /** Cada frase que empieza tiene su número: lo que llegue de otra anterior no cuenta. */
  let turn = 0;
  let disposed = false;
  let cancel: (() => void) | null = null;

  const set = (next: Partial<KbPlayerState>) => {
    state = { ...state, ...next };
    onChange(state);
  };
  const silence = () => {
    turn++;
    cancel?.();
    cancel = null;
    speaker.stop();
  };
  const halt = (problem: KbPlayerState["problem"] = null) => {
    silence();
    set({ playing: false, word: null, problem });
  };
  const next = () => {
    const mine = turn;
    cancel?.();
    cancel = wait(() => {
      if (mine !== turn) return;
      if (state.at < lines.length - 1) return start(state.at + 1);
      halt();
      onFinish();
    }, GAP[lines[state.at]?.kind] ?? GAP.text);
  };
  const start = (at: number) => {
    if (disposed) return;
    silence();
    const mine = turn;
    set({ at, playing: true, word: null, problem: null });
    const line = lines[at];
    if (!/[\p{L}\p{N}]/u.test(line.say)) {
      cancel = wait(() => mine === turn && next(), line.kind === "figure" ? SHOW.figure : SHOW.other);
      return;
    }
    const began = now();
    const letters = line.say.replace(/\s/g, "").length;
    cancel = wait(() => mine === turn && halt("failed"), longest(line.say));
    speaker.speak(line.say, {
      word: (word) => mine === turn && set({ word }),
      end: () => {
        if (mine !== turn) return;
        if (letters >= 15 && now() - began < letters * SILENT_MS_PER_LETTER) return halt("silent");
        next();
      },
      fail: () => mine === turn && halt("failed"),
    });
  };
  const clamp = (at: number) => Math.max(0, Math.min(lines.length - 1, at));

  return {
    /** Texto nuevo: se queda en pausa en esa frase. */
    setLines(nextLines: readonly Line[], at: number) {
      silence();
      disposed = false;
      lines = nextLines;
      set({ at: clamp(at), playing: false, word: null, problem: null });
    },
    play(at = state.at) {
      if (lines.length > 0) start(clamp(at));
    },
    pause: () => halt(),
    /** Se cerró el lector: nada que llegue tarde lo hace sonar, hasta que reciba otro texto. */
    dispose() {
      halt();
      disposed = true;
    },
    go(at: number) {
      if (lines.length === 0) return;
      if (state.playing) return start(clamp(at));
      set({ at: clamp(at), word: null, problem: null });
    },
    /** Cambió la voz o la velocidad: la frase vuelve a empezar con ella. */
    refresh() {
      if (state.playing) start(state.at);
    },
    state: () => state,
  };
}

// ─── Voces ────────────────────────────────────────────────────────────────────

export type KbVoice = { name: string; lang: string; voiceURI: string; localService: boolean };

/** De más a menos natural. Las de Apple con nombre de persona sin más (Eddy, Flo…) son robóticas. */
function naturalness({ name, voiceURI }: KbVoice): number {
  if (/premium|enhanced|mejorad|natural|neural|siri/i.test(`${name} ${voiceURI}`)) return 0;
  if (/^(?:paulina|m[oó]nica|marisol|jorge|juan|diego|ang[eé]lica|soledad|francisca|carlos|isabela)\b/i.test(name)) return 1;
  if (/google/i.test(name)) return 2;
  return /\b(?:eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i.test(name) ? 4 : 3;
}

/** Las voces en español, la más natural primero; a igualdad, la de México. */
export function spanishVoices<V extends KbVoice>(voices: readonly V[]): V[] {
  const rank = (voice: V) => naturalness(voice) + (/^es[-_]MX/i.test(voice.lang) ? 0 : 0.5);
  return voices.filter((voice) => /^es(?:[-_]|$)/i.test(voice.lang)).sort((a, b) => rank(a) - rank(b));
}

// ─── Donde se dejó ────────────────────────────────────────────────────────────

export type KbReaderSpot = { doc: string; at: number; text: string };

export function readSpot(stored: string | null): KbReaderSpot | null {
  try {
    const spot = JSON.parse(stored ?? "null") as Partial<KbReaderSpot> | null;
    return typeof spot?.doc === "string" && Number.isInteger(spot.at) && typeof spot.text === "string" ? { doc: spot.doc, at: spot.at!, text: spot.text } : null;
  } catch {
    return null;
  }
}
