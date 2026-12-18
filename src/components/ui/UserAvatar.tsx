import { userAvatarById, type Peinado, type UserAvatarSpec } from "@/src/lib/user-avatar";

/** El pelo que va detrás de la cabeza (largo, afro, coleta) y el que va encima (la parte de arriba y el fleco). */
function pelo(peinado: Peinado, color: string): { atras: React.ReactNode; frente: React.ReactNode } {
  const casco = <path d="M18.5 31 Q18 15 32 15 Q46 15 45.5 31 Q43 22.5 32 22 Q21 22.5 18.5 31 Z" fill={color} />;
  switch (peinado) {
    case "corto":
      return { atras: null, frente: casco };
    case "largo":
      return { atras: <path d="M16 32 Q15 13 32 13 Q49 13 48 32 V52 Q40 50 32 50 Q24 50 16 52 Z" fill={color} />, frente: casco };
    case "chongo":
      return { atras: <circle cx="32" cy="11.5" r="6.5" fill={color} />, frente: casco };
    case "coleta":
      return { atras: <path d="M44 22 Q55 26 52 44 Q49 36 44 33 Z" fill={color} />, frente: casco };
    case "flequillo":
      return { atras: null, frente: <path d="M18.5 32 Q17 14 32 14.5 Q47 15 45.5 30 Q40 25 34 25.5 Q30 20 22 26 Q20 28 18.5 32 Z" fill={color} /> };
    case "rizado":
      return {
        atras: null,
        frente: (
          <g fill={color}>
            {[
              [20, 24],
              [23.5, 18.5],
              [29, 15.5],
              [35, 15.5],
              [40.5, 18.5],
              [44, 24],
            ].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="5.2" />
            ))}
          </g>
        ),
      };
    case "afro":
      return { atras: <circle cx="32" cy="25" r="18.5" fill={color} />, frente: null };
    case "calvo":
      return { atras: null, frente: null };
  }
}

const TINTA = "#0B0B18";

/** El dibujo de un avatar, cuadrado de 64; el círculo que lo recorta lo pone quien lo usa. */
export function UserAvatarDrawing({ a }: { a: UserAvatarSpec }) {
  const p = pelo(a.peinado, a.pelo);
  return (
    <svg viewBox="0 0 64 64" className="size-full" aria-hidden data-avatar={a.id}>
      <rect width="64" height="64" fill={a.fondo} />
      {p.atras}
      <path d="M10 66 Q10 47 32 47 Q54 47 54 66 Z" fill={a.ropa} />
      <rect x="28" y="40" width="8" height="9" rx="3" fill={a.piel} />
      <circle cx="19" cy="32" r="3" fill={a.piel} />
      <circle cx="45" cy="32" r="3" fill={a.piel} />
      <circle cx="32" cy="30" r="13.5" fill={a.piel} />
      {a.aretes && (
        <g fill="#C8FE37">
          <circle cx="19" cy="36.5" r="1.8" />
          <circle cx="45" cy="36.5" r="1.8" />
        </g>
      )}
      {a.barba && <path d="M19.5 31 Q20 45 32 45 Q44 45 44.5 31 Q42 40 32 40 Q22 40 19.5 31 Z" fill={a.pelo} />}
      {p.frente}
      <g fill={TINTA}>
        <circle cx="27" cy="31" r="1.9" />
        <circle cx="37" cy="31" r="1.9" />
      </g>
      <path d="M28.5 36 Q32 39.5 35.5 36" fill="none" stroke={TINTA} strokeWidth="2" strokeLinecap="round" />
      {a.lentes && (
        <g fill="none" stroke={TINTA} strokeWidth="1.6">
          <circle cx="27" cy="31" r="4.3" />
          <circle cx="37" cy="31" r="4.3" />
          <path d="M31.3 31 H32.7" />
        </g>
      )}
    </svg>
  );
}

/** El avatar elegido dentro de su círculo, o nada si no hay (quien llama decide el respaldo). */
export function UserAvatar({ id, className = "size-10" }: { id: string | null | undefined; className?: string }) {
  const a = userAvatarById(id);
  if (!a) return null;
  return (
    <span className={`relative inline-flex shrink-0 overflow-hidden rounded-full ${className}`} aria-hidden>
      <UserAvatarDrawing a={a} />
    </span>
  );
}
