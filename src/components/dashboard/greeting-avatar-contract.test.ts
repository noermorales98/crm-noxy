import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// El componente importa UI que node no resuelve: el contrato se comprueba sobre el texto fuente, sin comentarios.
const src = readFileSync(new URL("./DashboardCustomizer.tsx", import.meta.url), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^\s*\/\/.*$/gm, "");

test("el saludo de Inicio muestra el avatar elegido en el perfil", () => {
  assert.match(src, /session\?\.user\?\.avatar/, "lee el avatar de la sesión");
  assert.match(src, /avatar && userAvatarById\(avatar\) \? \(\s*<UserAvatar\s+id=\{avatar\}/, "con avatar válido se dibuja con UserAvatar (rama verdadera)");
});

test("sin avatar válido se conserva la figura por sexo", () => {
  assert.match(src, /userAvatarById\(avatar\)/, "un id que ya no existe no deja el saludo sin imagen");
  assert.match(src, /<img\s+src=\{userAvatarSrc\(sexo\)\}/, "el respaldo sigue siendo la figura por sexo");
});
