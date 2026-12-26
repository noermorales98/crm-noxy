"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { SEARCH_MIN, type HitType, type SearchHit, type SearchResponse } from "@/src/lib/search-types";
import { stillMatching } from "@/src/lib/spotlight";

const DELAY_MS = 180;

type Answer = { query: string; hits: SearchHit[]; failed: HitType[]; error: string | null };
const NOTHING: Answer = { query: "", hits: [], failed: [], error: null };

/** Pide los resultados al parar de escribir. Una respuesta vieja nunca pisa a la nueva: se cancela. */
export function useSpotlightSearch(rawQuery: string) {
  const query = rawQuery.trim();
  const searchable = query.length >= SEARCH_MIN;
  const [answer, setAnswer] = useState<Answer>(NOTHING);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!searchable) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as SearchResponse;
        if (!Array.isArray(data.hits)) throw new Error("respuesta");
        setAnswer({ query, hits: data.hits, failed: data.failed ?? [], error: null });
      } catch (error) {
        if (controller.signal.aborted) return;
        const status = (error as Error).message;
        const reason = status === "401" ? "Tu sesión terminó. Vuelve a entrar." : error instanceof TypeError ? "No hay conexión." : "No se pudo buscar.";
        setAnswer({ query, hits: [], failed: [], error: reason });
      }
    }, DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, searchable, attempt]);

  const retry = useCallback(() => {
    setAnswer(NOTHING);
    setAttempt((current) => current + 1);
  }, []);

  const settled = !searchable || answer.query === query;
  // La misma lista mientras no cambie nada: así la fila elegida no salta.
  const hits = useMemo(() => (!searchable ? [] : settled ? answer.hits : stillMatching(answer.hits, query)), [answer, query, searchable, settled]);
  return { hits, loading: !settled, error: settled && searchable ? answer.error : null, failed: settled && searchable ? answer.failed : [], retry };
}
