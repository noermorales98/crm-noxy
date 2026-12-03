import { HugeiconsIcon } from "@hugeicons/react";
import { Facebook01Icon, InstagramIcon } from "@hugeicons/core-free-icons";

/** Icono de la red en un cuadrito de su color (Instagram, Facebook). */
export function NetworkIcon({ network, size = 28 }: { network: string; size?: number }) {
  const ig = network === "INSTAGRAM";
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-lg text-white ${ig ? "bg-[#C13584]" : "bg-[#1877F2]"}`}
      style={{ width: size, height: size }}
    >
      <HugeiconsIcon icon={ig ? InstagramIcon : Facebook01Icon} size={Math.round(size * 0.6)} />
    </span>
  );
}
