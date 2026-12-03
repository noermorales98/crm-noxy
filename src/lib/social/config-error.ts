/** Falta configuración del servidor (variables de entorno). Solo guarda NOMBRES de variables, nunca valores. */
export class SocialConfigError extends Error {
  readonly missing: string[];
  constructor(missing: string[]) {
    super(`Falta configurar: ${missing.join(", ")}.`);
    this.name = "SocialConfigError";
    this.missing = missing;
  }
}

/** Nombres de las variables de `names` que están vacías o ausentes en `env`. */
export function configMissing(env: Record<string, string | undefined>, names: string[]): string[] {
  return names.filter((n) => !(env[n] ?? "").trim());
}
