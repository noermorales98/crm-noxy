import type { AgentShape } from "@/src/lib/ai-agents";

const TINTA = "#0B0B18";
const r2 = (n: number) => +n.toFixed(2);

/** Colores de cada figura (paleta de Noxy). */
export const AGENT_COLOR: Record<AgentShape, string> = {
  flor: "#C8FE37",
  luna: "#DDE3FE",
  pinchos: "#5363EE",
  gota: "#CFF1DD",
  piedra: "#FFD9C7",
  trapecio: "#F9D3E6",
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
  <g fill={TINTA} stroke="none">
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
      <g stroke="#fff">
        <path d="M21.5 30.5 Q25 34 28.5 30.5" />
        <path d="M35.5 30.5 Q39 34 42.5 30.5" />
        <path d="M28 38.5 Q32 42 36 38.5 Z" fill="#fff" />
      </g>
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
        <g fill={TINTA} stroke="none">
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

/** La figura de un agente con su cara mínima, plana. `happy` pone cara feliz (^ ^). */
export function AgentFaceDrawing({ shape, happy = false }: { shape: AgentShape; happy?: boolean }) {
  const s = SHAPES[shape] ?? SHAPES.flor;
  return (
    <svg viewBox="0 0 64 64" className="absolute inset-0 size-full" aria-hidden data-agent-shape={shape}>
      {s.body}
      <g fill="none" stroke={TINTA} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        {happy ? (
          <>
            <path d="M21.5 32.5 L25 29 L28.5 32.5" />
            <path d="M35.5 32.5 L39 29 L42.5 32.5" />
            <path d="M26.5 37.5 Q32 44 37.5 37.5" />
          </>
        ) : (
          s.face
        )}
      </g>
    </svg>
  );
}

/** La carita del agente dentro de su círculo blanco, para listas, tarjetas y burbujas del chat. */
export function AgentFace({ shape, className = "size-10", happy = false }: { shape: AgentShape; className?: string; happy?: boolean }) {
  return (
    <span className={`relative inline-block shrink-0 overflow-hidden rounded-full bg-white ring-1 ring-line ${className}`}>
      <AgentFaceDrawing shape={shape} happy={happy} />
    </span>
  );
}
