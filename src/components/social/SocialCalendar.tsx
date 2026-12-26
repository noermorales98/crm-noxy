"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Chip, type ChipTone } from "@/src/components/ui";
import { cancunDay, monthGrid, postBadge, type Tone } from "@/src/lib/social/ui-rules";
import { NetworkIcon } from "./NetworkIcon";
import type { SocialPost } from "./social-api";

const WEEK = ["L", "M", "X", "J", "V", "S", "D"];
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const TONE: Record<Tone, ChipTone> = { ok: "done", err: "late", warn: "hot", info: "neutral", idle: "neutral" };

type Props = {
  year: number;
  month: number;
  posts: SocialPost[];
  truncated: boolean;
  loading: boolean;
  todayKey: string;
  onMonth: (delta: number) => void;
  onPick: (dayKey: string, posts: SocialPost[]) => void;
};

/** El día en que cuenta una publicación: cuando salió, cuando saldrá, o cuando se preparó. */
const dayOf = (p: SocialPost) => cancunDay(p.publishedAt ?? p.scheduledAt ?? p.createdAt);

export function SocialCalendar({ year, month, posts, truncated, loading, todayKey, onMonth, onPick }: Props) {
  const byDay = new Map<string, SocialPost[]>();
  for (const p of posts) byDay.set(dayOf(p), [...(byDay.get(dayOf(p)) ?? []), p]);
  const cells = monthGrid(year, month);
  return (
    <section aria-label="Publicaciones del mes" aria-busy={loading}>
      <div className="mb-3 flex items-center gap-1">
        <h2 className="mr-2 whitespace-nowrap text-base font-semibold text-text-primary first-letter:uppercase">
          {MONTHS[month]} {year}
        </h2>
        <button type="button" aria-label="Mes anterior" onClick={() => onMonth(-1)} className="flex size-11 items-center justify-center rounded-full text-text-secondary-strong hover:bg-nav-hover lg:size-10">
          <HugeiconsIcon icon={ArrowLeft01Icon} size={18} aria-hidden="true" />
        </button>
        <button type="button" aria-label="Mes siguiente" onClick={() => onMonth(1)} className="flex size-11 items-center justify-center rounded-full text-text-secondary-strong hover:bg-nav-hover lg:size-10">
          <HugeiconsIcon icon={ArrowRight01Icon} size={18} aria-hidden="true" />
        </button>
        <span className="ml-auto text-xs text-text-secondary max-sm:hidden">Publicado y programado</span>
      </div>
      {truncated && <p role="status" className="mb-2 text-xs text-text-secondary-strong">Hay más publicaciones de las que se muestran este mes.</p>}
      <div className="grid grid-cols-7 overflow-hidden rounded-surface border-l border-t border-line bg-surface-elevated">
        {WEEK.map((d) => (
          <div key={d} className="border-b border-r border-line px-2 py-1.5 text-center text-xs font-semibold text-text-secondary sm:text-left">
            {d}
          </div>
        ))}
        {cells.map((c) => {
          const list = c.inMonth ? (byDay.get(c.key) ?? []) : [];
          const today = c.key === todayKey;
          const base = "flex min-h-16 flex-col items-start gap-1 border-b border-r border-line p-1.5 text-left sm:min-h-24 sm:p-2";
          const num = (
            <span className={`text-xs tabular-nums ${c.inMonth ? "text-text-secondary" : "text-text-secondary/40"} ${today ? "rounded-full bg-brand-obsidian px-1.5 font-semibold text-white" : ""}`}>{c.day}</span>
          );
          if (list.length === 0) {
            return (
              <div key={c.key} className={`${base} ${c.inMonth ? "" : "bg-surface-app"}`}>
                {num}
              </div>
            );
          }
          const badge = postBadge(list[0].status);
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => onPick(c.key, list)}
              aria-label={`${c.day} de ${MONTHS[month]}: ${list.length} ${list.length === 1 ? "publicación" : "publicaciones"}, ${badge.label}`}
              className={`${base} outline-none transition-colors hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus`}
            >
              {num}
              <span className="flex items-center gap-1">
                <span aria-hidden="true" className="size-7 rounded-md bg-gradient-to-br from-[#c9d2fb] to-[#8d9cf0]" />
                <span className="hidden -space-x-1 sm:flex">
                  {[...new Set(list[0].targets.map((t) => t.account.network))].map((n) => (
                    <NetworkIcon key={n} network={n} size={16} />
                  ))}
                </span>
              </span>
              <span className="hidden sm:block">
                <Chip tone={TONE[badge.tone]}>{list.length > 1 ? `${list.length} publicaciones` : badge.label}</Chip>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
