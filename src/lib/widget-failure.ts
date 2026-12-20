/**
 * ¿Falló la lectura de este widget? Sí si alguna de sus claves falló y sigue sin llegar (una petición posterior pudo traerla).
 * Un 0 o una lista vacía que sí llegó no es un fallo: es un dato.
 */
export function widgetLoadFailed(keys: readonly string[], failedKeys: readonly string[], data: Record<string, unknown>): boolean {
  return keys.some((k) => failedKeys.includes(k) && data[k] === undefined);
}
