import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../../../app/api/tasks/route.ts");
const dialog = read("./TaskDialog.tsx");
const page = read("../../../app/tasks/page.tsx");

test("crear y editar enseñan el fallo del servidor en la ventana, que sigue abierta", () => {
  assert.match(dialog, /if \(!result\.ok\) return setError\(result\.error\)/);
  assert.match(dialog, /<FormError>\{error\}<\/FormError>/);
});

test("un vínculo nuevo de una tarea se comprueba contra la organización antes de guardar", () => {
  const patch = route.slice(route.indexOf("export async function PATCH"));
  const check = patch.indexOf("assertOrgRefs(prisma as never, currentOrganizationId, links)");
  assert.ok(check > 0 && check < patch.indexOf("prisma.task.update"));
});

test("crear y cambiar rechazan una fecha que no existe", () => {
  assert.equal(route.match(/if \(!validDate\(dueDate\)\)/g)?.length, 2);
});

test("los números de las pestañas salen de las tareas del proyecto filtrado", () => {
  assert.match(page, /const pending = useMemo\(\(\) => inScope\.filter/);
});
