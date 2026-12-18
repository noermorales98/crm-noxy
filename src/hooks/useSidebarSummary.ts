"use client";

import { useCallback, useEffect, useState } from "react";
import type { SidebarSummary } from "@/src/lib/sidebar-insights";

// Un solo resumen compartido: se pide al cambiar de pantalla (como mucho cada 30 s), al volver a la
// pestaña y cada 2 minutos. Con error y sin datos previos, `failed` lo dice: el sidebar no puede callar como si
// todo estuviera al día (crítica 2026-12-18, F12).
const FRESH_MS = 30_000;
const POLL_MS = 120_000;
let cache: { data: SidebarSummary; at: number } | null = null;
type Loaded = { data: SidebarSummary | null; ok: boolean };
let inflight: Promise<Loaded> | null = null;

function load(force: boolean): Promise<Loaded> {
  if (!force && cache && Date.now() - cache.at < FRESH_MS) return Promise.resolve({ data: cache.data, ok: true });
  if (inflight) return inflight;
  inflight = fetch("/api/sidebar/summary")
    .then((res) => (res.ok ? (res.json() as Promise<SidebarSummary>) : null))
    .then((data) => {
      if (data) cache = { data, at: Date.now() };
      return { data: data ?? cache?.data ?? null, ok: Boolean(data) };
    })
    .catch(() => ({ data: cache?.data ?? null, ok: false }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useSidebarSummary(pathname: string): { summary: SidebarSummary | null; failed: boolean; retry: () => void } {
  const [data, setData] = useState<SidebarSummary | null>(cache?.data ?? null);
  const [failed, setFailed] = useState(false);
  const retry = useCallback(() => {
    void load(true).then(({ data: value, ok }) => {
      if (value) setData(value);
      setFailed(!ok && !value);
    });
  }, []);
  useEffect(() => {
    let alive = true;
    const apply = ({ data: value, ok }: Loaded) => {
      if (!alive) return;
      if (value) setData(value);
      setFailed(!ok && !value);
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
  return { summary: data, failed, retry };
}
