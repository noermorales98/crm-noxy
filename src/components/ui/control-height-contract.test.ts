import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buttonClass } from "./button-class.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("un solo alto para botones, enlaces con aspecto de botón y campos: 44 px en el teléfono y 40 en escritorio", () => {
  for (const size of ["md", "sm"] as const) assert.match(buttonClass({ size }), /min-h-11[^"]*lg:min-h-10/);
  // La regla global (sin capa) gana a las utilidades: si no dice 40 en escritorio, los `<button>` miden más que los `<Link>`.
  const framed = read("../../styles/crm-framed.css");
  assert.match(framed, /@media \(min-width:1024px\) \{\s*\.noxy-product-frame :is\(button, input, select, summary, a\[role="button"\]\) \{ min-width: 40px; min-height: 40px; \}/);
  const globals = read("../../../app/globals.css");
  for (const name of ["crm-input", "noxy-form-control", "noxy-form-button", "crm-btn-primary", "crm-btn-ghost"]) assert.match(globals, new RegExp(`\\.${name} \\{\\s*@apply [^;]*min-h-11[^;]*lg:min-h-10`), name);
  // En una caja de texto, el alto propio tiene que repetirse en `lg:`: si no, el de los campos la encoge.
  for (const file of ["AiSkillsEditor", "AiSchedulesPanel"]) assert.match(read(`../settings/${file}.tsx`), /inputCls\} min-h-(\d+) lg:min-h-\1`/, file);
  const input = read("../../lib/crm-ui.ts");
  assert.match(input, /min-h-11 lg:min-h-10 px-3 py-2 /);
});
