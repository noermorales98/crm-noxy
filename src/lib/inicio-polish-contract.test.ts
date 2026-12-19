import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Pulido de Inicio (audit 14/20, P3): detalles medidos que no cambian el diseño.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("las cifras con enlace tienen un solo indicador de foco: el de la celda", () => {
  const strip = read("../components/ui/StatStrip.tsx");
  assert.match(strip, /data-focus-on-parent/);
  assert.doesNotMatch(strip, /className="outline-none after:absolute/);
  assert.match(read("../../app/globals.css"), /\[data-focus-on-parent\]:focus-visible\s*\{\s*outline:\s*2px solid transparent/);
});

test("cada fila de «Hoy» con acción de enlace tiene una sola parada de Tab", () => {
  const today = read("../components/dashboard/TodayStrip.tsx");
  const m = today.match(/<Link\s+href=\{row\.href\}\s+aria-label=\{`\$\{row\.actionLabel\}[\s\S]*?>/);
  assert.ok(m, "no se encontró el enlace de acción");
  assert.match(m![0], /tabIndex=\{-1\}/);
  assert.doesNotMatch(m![0], /aria-hidden/, "un enlace visible no se oculta al árbol de accesibilidad (control por voz)");
});

test("las pestañas animan solo el color, no todas las propiedades", () => {
  const w = read("../components/DashboardWidgets.tsx");
  assert.doesNotMatch(w, /transition-all/);
  assert.match(w, /transition-colors/);
});

test("el título de un bloque pasa a otra línea con el texto ampliado, no se corta", () => {
  const block = read("../components/ui/Block.tsx");
  const h2 = block.match(/<h2[^>]*>/)![0];
  assert.doesNotMatch(h2, /\btruncate\b/);
  assert.match(h2, /break-words/);
  assert.doesNotMatch(block, /text-\[15px\]/);
});

test("cambiar los datos del servidor no cuesta un render extra tras pintar", () => {
  const c = read("../components/dashboard/DashboardCustomizer.tsx");
  assert.doesNotMatch(c, /useEffect\(\(\) => setData\(initialData\)/);
  assert.match(c, /prevInitialData/);
});
