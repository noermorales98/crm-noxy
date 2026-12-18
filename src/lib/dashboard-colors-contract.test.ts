import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";
import { CRM_THEMES, contrastRatio, darkTheme } from "./crm-themes.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (path: string) => readFileSync(root + path, "utf8");
const css = read("app/globals.css");
const widgets = read("src/lib/dashboardWidgets.tsx");
const tabs = read("src/lib/dashboardTabs.tsx");

const TONES = ["violet", "orange", "red", "green", "blue"] as const; // indigo sigue el color de acción del tema
const ALL_TONES = ["indigo", ...TONES];

/** El CSS tal como lo emite el build (Tailwind escanea el código fuente y solo vuelca en :root lo que ve usado, salvo `@theme static`). */
// Se escanean solo los archivos del dashboard (no este test, que escribe los nombres completos y taparía el defecto).
const scanned = ["src/lib/dashboardWidgets.tsx", "src/lib/dashboardTabs.tsx", "src/components/dashboard/KpiWidget.tsx"];
const scoped = css.replace('@import "tailwindcss";', `@import "tailwindcss" source(none);\n${scanned.map((f) => `@source "${root}${f}";`).join("\n")}`);
assert.notEqual(scoped, css, "globals.css ya no empieza con @import \"tailwindcss\"");
const compiled = postcss([tailwindcss({ base: root })]).process(scoped, { from: root + "app/globals.css" }).then((r) => r.css);

/** El texto de un bloque `selector { … }` del CSS (primer cierre de llave). */
function block(source: string, selector: string): string {
  const start = source.indexOf(selector);
  assert.notEqual(start, -1, `no existe el bloque ${selector}`);
  return source.slice(start, source.indexOf("\n}", start));
}
const hex = (text: string, name: string): string => {
  const m = text.match(new RegExp(`--color-${name}:\\s*(#[0-9A-Fa-f]{6})`));
  assert.ok(m, `falta --color-${name} como hex`);
  return m![1];
};

test("#13 los widgets y las pestañas de Inicio no escriben colores a mano", () => {
  for (const [name, src] of [["dashboardWidgets.tsx", widgets], ["dashboardTabs.tsx", tabs]] as const) {
    assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/, `${name}: hex literal`);
    assert.doesNotMatch(src, /\brgba?\(|\bhsla?\(/, `${name}: color funcional literal`);
    assert.doesNotMatch(src, /\b(?:bg|text|border|ring|fill|stroke)-(?:green|blue|orange|red|amber|yellow|emerald|violet|purple|pink|rose|sky)-\d{2,3}\b/, `${name}: paleta de Tailwind`);
  }
});

test("#13 el CSS compilado emite en :root cada tono y su fondo suave, y cada punto", async () => {
  const out = await compiled;
  const start = out.indexOf(":root");
  assert.notEqual(start, -1, "el CSS compilado no tiene :root");
  const rootBlock = out.slice(start, out.indexOf("}", start)); // solo el :root del tema, no el bloque oscuro
  for (const tone of ALL_TONES) {
    assert.match(rootBlock, new RegExp(`--color-tone-${tone}:`), `${tone} no llega a :root`);
    assert.match(rootBlock, new RegExp(`--color-tone-${tone}-soft:`), `${tone}-soft no llega a :root`);
  }
  for (const dot of ["green", "orange", "amber", "red", "blue"]) assert.match(rootBlock, new RegExp(`--color-dot-${dot}:`), `dot-${dot}`);
});

test("#13 todo nombre de tono o punto que usa el código existe en el CSS (sin typos)", () => {
  const known = new Set([...css.matchAll(/--color-((?:tone|dot)-[a-z-]+):/g)].map((m) => m[1]));
  // Nombres que arma `tone("x")` con plantilla: se comprueban por el argumento.
  for (const [, name] of widgets.matchAll(/\btone\("([a-z]+)"\)/g)) {
    assert.ok(known.has(`tone-${name}`) && known.has(`tone-${name}-soft`), `tone("${name}") no existe en el CSS`);
  }
  for (const src of [widgets, tabs]) {
    for (const [, name] of src.matchAll(/--color-((?:tone|dot)-[a-z-]+)\)/g)) assert.ok(known.has(name), `var(--color-${name}) no existe`);
    for (const [, name] of src.matchAll(/\b(?:bg|text|border)-((?:tone|dot)-[a-z]+(?:-soft)?)\b/g)) assert.ok(known.has(name), `utilidad con ${name} que no existe`);
  }
});

test("#13 el bloque oscuro redefine cada tono y su fondo suave", () => {
  const dark = block(css, 'html[data-crm-scheme="dark"]');
  for (const tone of TONES) {
    assert.match(dark, new RegExp(`--color-tone-${tone}:\\s*#`), `${tone} oscuro`);
    assert.match(dark, new RegExp(`--color-tone-${tone}-soft:`), `${tone}-soft oscuro`);
  }
  assert.match(dark, /--color-tone-indigo-soft:/);
  // Éxito, peligro y aviso en oscuro los publica el shell (DARK_STATUS): un valor aquí quedaría tapado por el estilo en línea.
  assert.doesNotMatch(dark, /--color-(?:success|danger|warning)/, "estados en oscuro: los publica DARK_STATUS");
  assert.match(css, /--color-tone-indigo:\s*var\(--color-action-ink\)/);
});

test("#13 en claro, el icono se lee sobre su fondo suave (≥3:1) y el texto azul de la insignia (≥4.5:1)", () => {
  for (const tone of ["indigo", ...TONES]) {
    if (tone === "indigo") continue; // sigue el color de acción del tema, con su propio contraste
    assert.ok(contrastRatio(hex(css, `tone-${tone}`), hex(css, `tone-${tone}-soft`)) >= 3, `${tone} sobre su soft`);
  }
  assert.ok(contrastRatio(hex(css, "tone-blue"), hex(css, "tone-blue-soft")) >= 4.5, "texto de la insignia azul");
  for (const theme of CRM_THEMES) {
    for (const tone of TONES) assert.ok(contrastRatio(hex(css, `tone-${tone}`), theme.tokens.surfaceElevated) >= 3, `${theme.id} ${tone}`);
  }
});

test("#13 en oscuro, cada tono se lee sobre la tarjeta oscura de cada tema (≥4.5:1)", () => {
  const dark = block(css, 'html[data-crm-scheme="dark"]');
  for (const theme of CRM_THEMES) {
    const surface = darkTheme(theme).tokens.surfaceElevated;
    for (const tone of TONES) assert.ok(contrastRatio(hex(dark, `tone-${tone}`), surface) >= 4.5, `${theme.id} ${tone}`);
  }
});
