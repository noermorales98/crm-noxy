import { HugeiconsIcon } from "@hugeicons/react";
import { Facebook01Icon, HelpCircleIcon, InstagramIcon } from "@hugeicons/core-free-icons";
import { networkVisual } from "@/src/lib/social/networks";

/** Icono de la red en un cuadrito de su color (Instagram, Facebook). Una red no atendida lleva un icono neutro, nunca el de Facebook. */
export function NetworkIcon({ network, size = 28 }: { network: string; size?: number }) {
  const { tone } = networkVisual(network);
  const color = tone === "instagram" ? "bg-[#C13584] text-white" : tone === "facebook" ? "bg-[#1877F2] text-white" : "border border-line bg-surface-elevated text-text-secondary";
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-lg ${color}`} style={{ width: size, height: size }}>
      <HugeiconsIcon icon={tone === "instagram" ? InstagramIcon : tone === "facebook" ? Facebook01Icon : HelpCircleIcon} size={Math.round(size * 0.6)} />
    </span>
  );
}
