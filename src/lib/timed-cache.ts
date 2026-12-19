/**
 * Caché en memoria para datos lentos de terceros (Google Calendar en Inicio).
 *
 * - Un dato más joven que `ttlMs` se devuelve al instante, sin llamar.
 * - Si no, se lanza `load` (una sola vez por clave aunque lleguen varias peticiones) y se espera como mucho `timeoutMs`.
 * - Si se agota el tiempo se devuelve el dato anterior (aunque haya caducado, hasta `maxStaleMs`) o `null`; la petición sigue en segundo plano y refresca la caché.
 * - Si `load` falla se devuelve el dato anterior si lo hay; si no, el error se propaga y no se guarda nada.
 *
 * Vive en la memoria de cada instancia del servidor: no se comparte entre instancias ni sobrevive a un reinicio.
 * En serverless, la petición «en segundo plano» puede congelarse al terminar la respuesta: entonces el dato se refresca en la visita siguiente.
 */
export interface TimedCache<T> {
  get(key: string, load: () => Promise<T>, timeoutMs: number): Promise<T | null>;
  /** Olvida las entradas (y las peticiones en vuelo) cuya clave contiene `text`. */
  invalidate(text: string): void;
}

export function createTimedCache<T>({ ttlMs, maxEntries = 50, maxStaleMs = Infinity }: { ttlMs: number; maxEntries?: number; maxStaleMs?: number }): TimedCache<T> {
  const entries = new Map<string, { value: T; at: number }>();
  const inflight = new Map<string, Promise<T>>();

  function store(key: string, value: T) {
    entries.delete(key); // reinsertar la mueve al final: Map conserva el orden de inserción
    entries.set(key, { value, at: Date.now() });
    while (entries.size > maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      entries.delete(oldest);
    }
  }

  function start(key: string, load: () => Promise<T>): Promise<T> {
    const running = inflight.get(key);
    if (running) return running;
    const promise: Promise<T> = load().then((value) => {
      if (inflight.get(key) === promise) store(key, value); // invalidada mientras volaba: no se guarda
      return value;
    });
    inflight.set(key, promise);
    const clear = () => {
      if (inflight.get(key) === promise) inflight.delete(key);
    };
    promise.then(clear, clear);
    return promise;
  }

  return {
    async get(key, load, timeoutMs) {
      const found = entries.get(key);
      if (found && Date.now() - found.at < ttlMs) return found.value;
      // El dato caducado solo sirve de respaldo si no es demasiado viejo.
      const entry = found && Date.now() - found.at <= maxStaleMs ? found : undefined;

      const promise = start(key, load);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), timeoutMs);
      });
      try {
        const result = await Promise.race([promise, timeout]);
        return result === "timeout" ? (entry?.value ?? null) : result;
      } catch (error) {
        if (entry) return entry.value;
        throw error;
      } finally {
        clearTimeout(timer);
      }
    },
    invalidate(text) {
      for (const key of [...entries.keys()]) if (key.includes(text)) entries.delete(key);
      for (const key of [...inflight.keys()]) if (key.includes(text)) inflight.delete(key);
    },
  };
}
