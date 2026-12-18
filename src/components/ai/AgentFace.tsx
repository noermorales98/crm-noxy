import "@/src/styles/agents.css";
import type { AgentShape } from "@/src/lib/ai-agents";

const TINTA = "#0B0B18";
const r2 = (n: number) => +n.toFixed(2);

/** Colores de cada figura (paleta de Noxy). */
/**
 * Paleta pastel pareja (misma luminosidad, matiz distinto) para que ningún agente grite más que otro. Evita los tonos
 * de la interfaz: Lima es «urgente» en DESIGN.md y #DDE3FE es la pastilla activa del menú.
 */
export const AGENT_COLOR: Record<AgentShape, string> = {
  flor: "#FBE29C", // Sunny · mantequilla
  luna: "#E3DAFB", // Luna · lila
  pinchos: "#BFE0F5", // Spike · cielo
  gota: "#C9EEDA", // Penny · menta
  piedra: "#FFD3BF", // Ruby · durazno
  trapecio: "#F8CFE2", // Tina · rosa
};

const petals = (cx: number, cy: number, n: number, radius: number) =>
  Array.from({ length: n }, (_, i) => ({ x: r2(cx + Math.cos((i / n) * Math.PI * 2) * radius), y: r2(cy + Math.sin((i / n) * Math.PI * 2) * radius) }));
const spikes = (cx: number, cy: number, n: number, out: number, inn: number) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const r = i % 2 ? inn : out;
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    return `${r2(cx + Math.cos(a) * r)},${r2(cy + Math.sin(a) * r)}`;
  }).join(" ");
const FLOWER = petals(32, 38, 8, 19);

const Eyes = () => (
  <g className="agent-eyes" fill={TINTA} stroke="none">
    <circle cx="25" cy="31" r="2.7" />
    <circle cx="39" cy="31" r="2.7" />
  </g>
);
const Smile = () => <path d="M27.5 38.5 Q32 42.5 36.5 38.5" />;
const star = (cx: number, cy: number) => spikes(cx, cy, 5, 4, 1.7);

const SHAPES: Record<AgentShape, { body: React.ReactNode; face: React.ReactNode }> = {
  flor: {
    body: (
      <g fill={AGENT_COLOR.flor}>
        <circle cx="32" cy="38" r="21" />
        {FLOWER.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="10" />
        ))}
      </g>
    ),
    face: (
      <>
        <Eyes />
        <Smile />
      </>
    ),
  },
  luna: {
    body: <circle cx="22" cy="27" r="33" fill={AGENT_COLOR.luna} />,
    face: (
      <>
        <Eyes />
        <Smile />
      </>
    ),
  },
  pinchos: {
    body: <polygon points={spikes(36, 40, 11, 31, 23)} fill={AGENT_COLOR.pinchos} stroke={AGENT_COLOR.pinchos} strokeWidth="3" strokeLinejoin="round" />,
    face: (
      <>
        <path d="M21.5 30.5 Q25 34 28.5 30.5" />
        <path d="M35.5 30.5 Q39 34 42.5 30.5" />
        <path d="M28 38.5 Q32 42 36 38.5 Z" fill={TINTA} />
      </>
    ),
  },
  gota: {
    body: <circle cx="32" cy="44" r="31" fill={AGENT_COLOR.gota} />,
    face: (
      <>
        <Eyes />
        <path d="M30.5 36 Q35 37.5 31.5 39.5 Q35 41.5 30.5 43" />
      </>
    ),
  },
  piedra: {
    body: <ellipse cx="34" cy="38" rx="30" ry="27" transform="rotate(-24 34 38)" fill={AGENT_COLOR.piedra} />,
    face: (
      <>
        <g className="agent-eyes" fill={TINTA} stroke="none">
          <polygon points={star(25, 31)} />
          <polygon points={star(39, 31)} />
        </g>
        <path d="M27.5 38 Q32 43 37 37.5" />
      </>
    ),
  },
  trapecio: {
    body: <polygon points="19,4 45,4 64,64 0,64" fill={AGENT_COLOR.trapecio} />,
    face: (
      <>
        <path d="M21.5 31 H28.5 M35.5 31 H42.5" />
        <path d="M28.5 39 H35.5" />
      </>
    ),
  },
};

/** Las que giran al pasar el cursor; las demás se mecen. */
const SPINS: ReadonlySet<AgentShape> = new Set(["flor", "pinchos"]);

/**
 * La figura de un agente con sus tres caras (normal, feliz y pensando). Cuál se ve y cómo se mueve lo decide el CSS
 * (.agent-* en app/globals.css): feliz al pasar el cursor por una tarjeta `.agent-hover` o con `data-agent-happy`,
 * pensando dentro de `.agent-thinking`.
 */
export function AgentFaceDrawing({ shape }: { shape: AgentShape }) {
  const s = SHAPES[shape] ?? SHAPES.flor;
  return (
    <svg viewBox="0 0 64 64" className="absolute inset-0 size-full" aria-hidden data-agent-shape={shape}>
      <g className={`agent-shape ${SPINS.has(shape) ? "agent-spin" : "agent-float"}`}>{s.body}</g>
      <g className="agent-gaze" fill="none" stroke={TINTA} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <g className="agent-normal">{s.face}</g>
        <g className="agent-happy">
          <path d="M21.5 32.5 L25 29 L28.5 32.5" />
          <path d="M35.5 32.5 L39 29 L42.5 32.5" />
          <path d="M26.5 37.5 Q32 44 37.5 37.5" />
        </g>
        <g className="agent-think">
          <g className="agent-look" fill={TINTA} stroke="none">
            <circle cx="26" cy="29" r="2.7" />
            <circle cx="40" cy="29" r="2.7" />
          </g>
          <path d="M28 40 Q30 38.4 32 40 Q34 41.6 36 40" />
        </g>
      </g>
    </svg>
  );
}

/**
 * La carita del agente dentro de su círculo blanco, para tarjetas, encabezados y el chat. `happy` la deja feliz,
 * `thinking` la pone a pensar (se mece y mira de un lado a otro).
 */
export function AgentFace({ shape, className = "size-10", happy = false, thinking = false }: { shape: AgentShape; className?: string; happy?: boolean; thinking?: boolean }) {
  return (
    <span
      data-agent-happy={happy || undefined}
      className={`agent-face-wrap relative inline-block shrink-0 overflow-hidden rounded-full bg-white shadow-[inset_0_0_0_1px_rgb(11_11_24/0.10)] ${thinking ? "agent-thinking" : ""} ${className}`}
    >
      <AgentFaceDrawing shape={shape} />
    </span>
  );
}
