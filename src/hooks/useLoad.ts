"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { vaultRequest } from "@/src/lib/vault-ui";

type State<T> = { url: string; data: T | null; error: string };

/**
 * Lee `url` y distingue cargando, fallo y datos. Al cambiar de dirección se descarta la respuesta anterior.
 * `action` completa «No se pudo …». `reload` conserva lo que ya se ve; `retry` vuelve a mostrar la carga.
 */
export function useLoad<T>(action: string, url: string) {
  const [state, setState] = useState<State<T> | null>(null);
  const latest = useRef(0);
  const reload = useCallback(() => {
    const request = ++latest.current;
    return vaultRequest<T>(action, url).then((result) => {
      if (request !== latest.current) return;
      setState((current) => (result.ok ? { url, data: result.data, error: "" } : { url, data: current?.url === url ? current.data : null, error: result.error }));
    });
  }, [action, url]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const current = state?.url === url ? state : null;
  const retry = () => {
    setState(null);
    void reload();
  };
  const setData = (change: (data: T) => T) => {
    // Lo que venga de camino se leyó antes de este cambio: ya no vale.
    latest.current += 1;
    setState((now) => (now?.data ? { ...now, data: change(now.data) } : now));
  };
  return { data: current?.data ?? null, error: current?.error ?? "", loading: !current, reload, retry, setData };
}
