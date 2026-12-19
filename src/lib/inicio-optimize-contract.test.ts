import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

// Contrato de rendimiento de Inicio (audit 14/20, P2-1 y P2-3), comprobado sobre el código fuente:
// dashboardData.ts importa prisma y los componentes son TSX, que el runner de node no resuelve.
function read(path: string): string {
  const url = new URL(path, import.meta.url);
  assert.ok(existsSync(url), `falta ${path}`);
  return readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

const data = read("./dashboardData.ts");
const widgets = read("./dashboardWidgets.tsx");

function fetcher(name: string): string {
  const start = data.indexOf(`\n  ${name}: async`);
  assert.notEqual(start, -1, `no existe el fetcher ${name}`);
  const next = data.indexOf("\n  },\n", start);
  return data.slice(start, next === -1 ? undefined : next);
}

function widget(id: string): string {
  const start = widgets.indexOf(`id: "${id}"`);
  assert.notEqual(start, -1, `no existe el widget ${id}`);
  const next = widgets.indexOf("\n  {\n    id:", start + 1);
  return widgets.slice(start, next === -1 ? undefined : next);
}

test("P2-1 la lista de seguimientos vencidos tiene límite y la cifra se cuenta en la base", () => {
  assert.match(fetcher("followUpDeals"), /\btake:/, "followUpDeals debe limitar las filas");
  assert.match(fetcher("followUpCount"), /deal\.count\(/, "la cifra se cuenta con count");
  assert.match(data, /followUpCount\?: number/);
});

test("P2-1 la cifra usa followUpCount y la lista followUpDeals", () => {
  const kpi = widget("followups_overdue");
  assert.match(kpi, /dataKeys: \["followUpCount"\]/);
  assert.doesNotMatch(kpi, /followUpDeals/, "la cifra no cuenta las filas de la lista");
  const list = widget("followups_overdue_list");
  assert.match(list, /dataKeys: \["followUpDeals"\]/);
});

test("P2-3 la librería de arrastre solo la importan los módulos de edición", () => {
  for (const view of ["../components/dashboard/DashboardGrid.tsx", "../components/DashboardWidgets.tsx"]) {
    const src = read(view);
    assert.doesNotMatch(src, /@hello-pangea\/dnd/, `${view} no importa dnd`);
    assert.match(src, /dynamic\(\s*\(\) => import\([^)]*Edit"\)[\s\S]*?ssr: false[\s\S]*?loading:/, `${view} carga la edición con dynamic, sin SSR y con marcador`);
  }
  for (const edit of ["../components/dashboard/DashboardGridEdit.tsx", "../components/dashboard/DashboardTabsEdit.tsx"]) {
    assert.match(read(edit), /@hello-pangea\/dnd/, `${edit} es quien usa dnd`);
  }
});

test("P2-3 el sidebar (todas las páginas) no arrastra dnd: el árbol de Docs se carga dinámico", () => {
  const sidebar = read("../components/Sidebar.tsx");
  assert.doesNotMatch(sidebar, /kb\/KbSidebarTree/, "Sidebar no importa el módulo del árbol");
  assert.match(sidebar, /kb\/KbRootActions/);
  const ctx = read("../components/ContextContent.tsx");
  assert.doesNotMatch(ctx, /import KbSidebarTree/, "ContextContent no importa el árbol de forma estática");
  assert.match(ctx, /dynamic\(\s*\(\) => import\(\s*"@\/src\/components\/kb\/KbSidebarTree"/);
  assert.doesNotMatch(read("../components/kb/KbRootActions.tsx"), /@hello-pangea\/dnd/);
});

test("P2-1 la cifra y la lista cuentan con el mismo filtro, y el recorte es estable", () => {
  const where = (name: string) => fetcher(name).match(/where: (\{[^\n]*\}),?\n/)?.[1];
  assert.ok(where("followUpCount"));
  assert.equal(where("followUpCount"), where("followUpDeals"));
  assert.match(fetcher("followUpDeals"), /\{ id: "asc" \}/, "desempate estable con take");
});

test("P2-3 «Personalizar» precarga los módulos de edición en reposo", () => {
  const c = read("../components/dashboard/DashboardCustomizer.tsx");
  assert.match(c, /requestIdleCallback/);
  assert.match(c, /import\("@\/src\/components\/dashboard\/DashboardGridEdit"\)/);
  assert.match(c, /import\("@\/src\/components\/dashboard\/DashboardTabsEdit"\)/);
});
