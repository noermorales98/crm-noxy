import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// «Redactar» de /emails es un botón circular negro flotante abajo a la derecha (petición de la dueña, 2026-12-20).
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const read = (p: string) => strip(readFileSync(new URL(p, import.meta.url), "utf8"));
const controls = read("./PageControls.tsx");
const header = read("../context/HeaderContext.tsx");
const emails = read("../../app/emails/page.tsx");

test("una acción de cabecera puede declararse flotante", () => {
  assert.match(header, /floating\?: boolean/);
});

test("«Redactar» de /emails se declara flotante", () => {
  assert.match(emails, /key: "compose"[^}]*floating: true/);
});

test("las acciones flotantes salen de la barra y se pintan como botón circular negro fijo, en un portal", () => {
  assert.match(controls, /function FloatingAction\(/);
  assert.match(controls, /createPortal\(/);
  assert.match(controls, /fixed right-4/);
  // negro en tema claro y blanco con icono negro en oscuro: sigue los colores del tema (texto primario / fondo de la app)
  assert.match(controls, /size-14 [^"]*rounded-full bg-text-primary text-surface-app/);
  assert.doesNotMatch(controls, /bg-brand-obsidian text-white/);
  // la sombra es la de overlay de DESIGN.md (0 8px 8px .10), no una propia; el anillo de foco se separa con el fondo de la app
  assert.match(controls, /shadow-\[0_8px_8px_rgb\(11_11_24\/0\.10\)\]/);
  assert.match(controls, /focus-visible:ring-offset-surface-app/);
  assert.match(controls, /lg:hidden/);
  // fuera de los segmentos y del botón principal de la barra
  assert.match(controls, /\.filter\(\(action\) => !action\.active && !action\.floating\)/);
  assert.match(controls, /action\.active && !action\.floating/);
});

test("el botón flotante queda sobre la barra inferior del móvil, se oculta con un diálogo abierto y al leer un correo", () => {
  assert.match(controls, /bottom-\[calc\(5\.5rem\+env\(safe-area-inset-bottom,0px\)\)\]/);
  assert.match(controls, /z-\[45\] grid size-14/);
  // un diálogo modal queda en su propio contexto de apilamiento: el botón (en body) se oculta mientras haya uno abierto
  assert.match(controls, /\[role="dialog"\]\[aria-modal="true"\]/);
  assert.match(controls, /new MutationObserver\(onChange\)/);
  assert.match(controls, /useSyncExternalStore\(subscribeModalOpen, isModalOpen, \(\) => false\)/);
  // sin desmontarlo: useDialog devuelve el foco a quien abrió el diálogo, que debe seguir en el DOM
  assert.match(controls, /!mounted \|\| config\.hideBarOnMobile\) return null/);
  assert.doesNotMatch(controls, /modalOpen \|\| config\.hideBarOnMobile/);
  assert.match(controls, /modalOpen \? "pointer-events-none opacity-0 " : ""/);
  assert.match(controls, /tabIndex=\{modalOpen \? -1 : undefined\}/);
  assert.match(controls, /config\.hideBarOnMobile/);
});
