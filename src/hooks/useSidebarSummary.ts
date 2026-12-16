"use client";

import { useEffect, useState } from "react";
import type { SidebarSummary } from "@/src/lib/sidebar-insights";

// Un solo resumen compartido: se pide al cambiar de pantalla (como mucho cada 30 s), al volver a la
// pestaña y cada 2 minutos. Sin red o con error, el sidebar sigue igual, sin avisos.
const FRESH_MS = 30_000;
const POLL_MS = 120_000;
let cache: { data: SidebarSummary; at: number } | null = null;
let inflight: Promise<SidebarSummary | null> | null = null;

function load(force: boolean): Promise<SidebarSummary | null> {
  if (!force && cache && Date.now() - cache.at < FRESH_MS) return Promise.resolve(cache.data);
  if (inflight) return inflight;
  inflight = fetch("/api/sidebar/summary")
    .then((res) => (res.ok ? (res.json() as Promise<SidebarSummary>) : null))
    .then((data) => {
      if (data) cache = { data, at: Date.now() };
      return data ?? cache?.data ?? null;
    })
    .catch(() => cache?.data ?? null)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useSidebarSummary(pathname: string): SidebarSummary | null {
  const [data, setData] = useState<SidebarSummary | null>(cache?.data ?? null);
  useEffect(() => {
    let alive = true;
    const apply = (value: SidebarSummary | null) => {
      if (alive && value) setData(value);
    };
    load(false).then(apply);
    const onFocus = () => load(false).then(apply);
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load(true).then(apply);
    }, POLL_MS);
    return () => {
      alive = false;
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, [pathname]);
  return data;
}
