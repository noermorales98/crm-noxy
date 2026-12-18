/**
 * Espera `promise` como mucho `ms`; si tarda más, devuelve `fallback` y la carga sigue sin ella.
 * Un error de la promesa se propaga (no se confunde con «tardó»). El temporizador se cancela siempre.
 */
export async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
