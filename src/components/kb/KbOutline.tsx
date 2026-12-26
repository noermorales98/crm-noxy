"use client";

import { useEffect, useState, type RefObject } from "react";

type Entry = { text: string; level: number };
const headingsIn = (body: HTMLElement | null) => [...(body?.querySelectorAll<HTMLElement>("h1, h2:not(.sr-only), h3") ?? [])].filter((heading) => heading.textContent?.trim());

/** «En este documento»: los títulos, a la izquierda del texto cuando hay sitio, con los colores del documento. */
export function KbOutline({ bodyRef, content, view }: { bodyRef: RefObject<HTMLElement | null>; content: string; view: string }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    // Los títulos se leen de lo que se ve, así sirven igual al leer y al escribir.
    const next = headingsIn(bodyRef.current).map((heading) => ({ text: heading.textContent!.trim(), level: Number(heading.localName[1]) }));
    setEntries((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
  }, [bodyRef, content, view]);

  useEffect(() => {
    const scroller = bodyRef.current?.closest("[data-kb-scroll]");
    if (!scroller || entries.length < 2) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const line = scroller.getBoundingClientRect().top + 120;
      const passed = headingsIn(bodyRef.current).filter((heading) => heading.getBoundingClientRect().top <= line).length;
      setCurrent(Math.max(0, passed - 1));
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    read();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [bodyRef, entries]);

  if (entries.length < 2) return null;
  const top = Math.min(...entries.map((entry) => entry.level));
  const go = (index: number) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    headingsIn(bodyRef.current)[index]?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
  };
  return (
    <div className="absolute inset-y-6 left-4 hidden w-[calc((100%-708px)/2-40px)] max-w-52 @min-[1060px]:block">
      <nav aria-label="En este documento" className="sticky top-20 max-h-[calc(100dvh-12rem)] overflow-y-auto pb-2 text-sm">
        <p className="mb-1 px-2 text-xs font-semibold">En este documento</p>
        <ul>
          {entries.map((entry, index) => (
            <li key={index}>
              <button
                type="button"
                onClick={() => go(index)}
                aria-current={index === current ? "location" : undefined}
                style={{ paddingLeft: `${8 + (entry.level - top) * 12}px` }}
                className={`block min-h-8! w-full rounded-control py-1 pr-2 text-left leading-snug outline-none [overflow-wrap:anywhere] hover:bg-[color-mix(in_srgb,currentColor_8%,transparent)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-current ${index === current ? "bg-[color-mix(in_srgb,currentColor_8%,transparent)] font-semibold" : ""}`}
              >
                {entry.text}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
