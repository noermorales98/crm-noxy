import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * La subida automática de `02-DOCS/wiki` a GitHub la hace el arnés de desarrollo (rsc) en el equipo de quien programa,
 * no el CRM. Se apaga con un archivo que mira en cada turno y con una línea en `.rsc.json`, que es lo que comparte el
 * proyecto. Es lo mismo que hace `rsc knowledge-sync on|off`.
 */
const NAME = "knowledge-sync";
const switchFile = (root: string) => join(root, ".rsc", `.no-${NAME}`);
const configFile = (root: string) => join(root, ".rsc.json");

/** `null` si aquí no hay arnés: en la web publicada no hay nada que encender. */
export function readProjectSync(root: string): { enabled: boolean } | null {
  if (!existsSync(configFile(root)) || !existsSync(join(root, ".rsc"))) return null;
  return { enabled: !existsSync(switchFile(root)) };
}

export function writeProjectSync(root: string, enabled: boolean): { enabled: boolean } | null {
  if (!readProjectSync(root)) return null;
  // Primero se lee: si `.rsc.json` está roto, falla antes de cambiar nada.
  const before = readFileSync(configFile(root), "utf8");
  const config = JSON.parse(before) as { optOuts?: string[] };
  const others = (config.optOuts ?? []).filter((name) => name !== NAME);
  config.optOuts = enabled ? others : [...others, NAME].sort();
  const save = () => {
    const after = `${JSON.stringify(config, null, 2)}\n`;
    if (after !== before) writeFileSync(configFile(root), after);
  };
  // El archivo manda. Al encender se quita al final: si algo falla a medias, se queda apagado.
  if (enabled) {
    save();
    rmSync(switchFile(root), { force: true });
  } else {
    mkdirSync(join(root, ".rsc"), { recursive: true });
    writeFileSync(switchFile(root), "");
    save();
  }
  return readProjectSync(root);
}
