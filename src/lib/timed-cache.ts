/**
 * Caché en memoria para datos lentos de terceros (Google Calendar en Inicio).
 *
 * - Un dato más joven que `ttlMs` se devuelve al instante, sin llamar.
 * - Si no, se lanza `load` (una sola vez por clave aunque lleguen varias peticiones) y se espera como mucho `timeoutMs`.
 * - Si se agota el tiempo se devuelve el dato anterior (aunque haya caducado) o `null`; la petición sigue en segundo plano y refresca la caché.
 * - Si `load` falla se devuelve el dato anterior si lo hay; si no, el error se propaga y no se guarda nada.
 *
 * Vive en la memoria de cada instancia del servidor: no se comparte entre instancias ni sobrevive a un reinicio.
 */
export interface TimedCache<T> {
  get(key: string, load: () => Promise<T>, timeoutMs: number): Promise<T | null>;
}

export function createTimedCache<T>({ ttlMs, maxEntries = 50 }: { ttlMs: number; maxEntries?: number }): TimedCache<T> {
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
    const promise = load().then((value) => {
      store(key, value);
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
      const entry = entries.get(key);
      if (entry && Date.now() - entry.at < ttlMs) return entry.value;

      const promise = start(key, load);
      promise.catch(() => {}); // si nadie la espera ya, un fallo tardío no debe quedar sin tratar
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
  };
}
