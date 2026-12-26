import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const API = "app/api/projects/[id]";

test("el enlace público no pide los envíos nuevos; la ficha privada sí", () => {
  assert.doesNotMatch(read("src/lib/project-public.ts"), /includeLeads/);
  assert.match(read(`${API}/submissions/route.ts`), /includeLeads: true/);
});

test("guardar un proyecto rechaza el nombre vacío y los tipos raros", () => {
  const route = read(`${API}/route.ts`);
  assert.match(route, /"name" in data && !data\.name/);
  assert.match(route, /value !== null && typeof value !== "string"/);
});

test("las rutas de la ficha responden en español", () => {
  for (const path of ["route.ts", "share/route.ts", "submissions/route.ts", "activity/route.ts", "activity/[activityId]/route.ts"]) {
    assert.doesNotMatch(read(`${API}/${path}`), /"(Unauthorized|Not found|Project not found[^"]*|Internal Server Error)"/, path);
  }
});

test("sin sesión se va a entrar y «Info» lleva al resumen", () => {
  assert.match(read("src/lib/project-info.ts"), /redirect\("\/login"\)/);
  assert.match(read("app/projects/[id]/info/page.tsx"), /redirect\(`\/projects\/\$\{id\}`\)/);
  for (const page of ["layout.tsx", "page.tsx", "docs/page.tsx", "correo/page.tsx", "tareas/page.tsx", "registros/page.tsx", "actividad/page.tsx"]) {
    const source = read(`app/projects/[id]/${page}`);
    assert.match(source, /requireProject\(/, page);
    assert.doesNotMatch(source, /Access Denied/, page);
  }
});
