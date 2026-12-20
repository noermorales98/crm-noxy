import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
import test from "node:test";

// Simplificación del selector de vistas (petición de la dueña, 2026-12-20): sin borde negro en la vista elegida,
// sin «⋯» pegado a la pestaña y con las acciones de la vista (renombrar, restaurar, borrar) dentro de «Personalizar».
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const read = (p: string) => strip(readFileSync(new URL(p, import.meta.url), "utf8"));
const switcher = read("./DashboardViewSwitcher.tsx");
const customizer = read("./DashboardCustomizer.tsx");

test("la vista elegida no lleva borde oscuro ni anillo: se distingue por relleno y peso", () => {
  assert.doesNotMatch(switcher, /ring-1 ring-inset/);
  assert.doesNotMatch(switcher, /border-\[var\(--nav-active-ink\)\]/);
  assert.match(switcher, /border-transparent bg-nav-active font-semibold/);
});

test("el selector ya no pinta el menú «⋯» junto a la pestaña ni guarda los diálogos de acciones", () => {
  assert.doesNotMatch(switcher, /ActionMenu/);
  assert.doesNotMatch(switcher, /RenameDialog|ConfirmDialog|onRename|onRestore|onDelete/);
});

test("las acciones de la vista viven en ViewActionsMenu, dentro de la barra de edición de «Personalizar»", () => {
  assert.ok(existsSync(new URL("./ViewActionsMenu.tsx", import.meta.url)), "falta ViewActionsMenu.tsx");
  const menu = read("./ViewActionsMenu.tsx");
  assert.match(menu, /export function ViewActionsMenu/);
  assert.match(menu, /<ActionMenu/);
  assert.match(menu, /deleteViewMessage\(confirm\.view,/);
  assert.match(menu, /createPortal\(/);
  assert.equal((menu.match(/max-sm:mt-auto/g) ?? []).length, 2);
  // Solo en edición: dentro del bloque `editMode && (` de la barra.
  const bar = customizer.slice(customizer.indexOf('id="dashboard-listo"') - 1800, customizer.indexOf('id="dashboard-listo"'));
  assert.match(bar, /<ViewActionsMenu/);
  assert.match(customizer, /import \{ ViewActionsMenu \}/);
});

// «Nueva vista» también se unifica en «Personalizar» (petición de la dueña, 2026-12-20): el selector queda solo con píldoras.
test("el selector ya no tiene botón «Nueva vista» ni diálogo de crear", () => {
  assert.doesNotMatch(switcher, /Nueva vista|NewViewDialog|onCreate|newButtonRef/);
  assert.doesNotMatch(switcher, /ml-auto flex shrink-0/);
});

test("«Nueva vista» es la primera acción del menú de Personalizar y abre el diálogo con la vista activa", () => {
  const menu = read("./ViewActionsMenu.tsx");
  assert.match(menu, /key: "create", label: "Nueva vista"/);
  assert.match(menu, /<NewViewDialog open=\{creating\} views=\{views\} active=\{active\}/);
  assert.match(menu, /onCreate: \(input: \{ name: string; from: StartFrom; copyOf\?: string \}\)/);
  assert.ok(menu.indexOf('key: "create"') < menu.indexOf('key: "rename"') || menu.indexOf('key: "create"') < menu.indexOf("action === \"rename\""));
  assert.match(customizer, /<ViewActionsMenu[\s\S]*?onCreate=\{handleCreateView\}/);
  assert.doesNotMatch(customizer.match(/<DashboardViewSwitcher[\s\S]*?\/>/)?.[0] ?? "", /onCreate/);
});
