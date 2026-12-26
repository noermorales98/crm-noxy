import assert from "node:assert/strict";
import test from "node:test";
import { AGENTS } from "./ai-agents.ts";
import { FACTORY_SKILLS } from "./ai-skills.ts";
import { FEATURED, featuredTemplates, firstBlank, pickerGroups, TEMPLATES, visibleTemplates } from "./assistant-templates.ts";
import type { Viewer } from "./assistant-datasets.ts";

const owner: Viewer = { role: "OWNER", permissions: null };
const contentOnly: Viewer = { role: "MEMBER", permissions: { crm: false, content: true, kb: false } };

test("las plantillas son únicas, caben en la lista y apuntan a un agente que existe", () => {
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length);
  assert.equal(new Set(TEMPLATES.map((t) => t.title)).size, TEMPLATES.length);
  for (const t of TEMPLATES) {
    assert.ok(t.title.length <= 60 && AGENTS.some((a) => a.id === t.agent), t.id);
    assert.doesNotMatch(t.prompt, /b[óo]veda|contraseña/i, t.id);
  }
  for (const id of FEATURED) assert.equal(firstBlank(TEMPLATES.find((t) => t.id === id)!.prompt), null, `${id} se envía al tocarla: no puede tener huecos`);
});

test("cada persona ve solo las plantillas de lo que puede abrir", () => {
  assert.equal(visibleTemplates(owner).length, TEMPLATES.length);
  assert.ok(visibleTemplates(contentOnly).every((t) => t.module === "content"));
  assert.ok(featuredTemplates(contentOnly).length > 0);
  assert.ok(featuredTemplates(contentOnly).every((t) => !firstBlank(t.prompt)), "se envían al tocarlas: sin huecos");
  assert.equal(featuredTemplates(owner).length, 4);
});

test("el selector busca sin acentos, respeta al agente y suma las habilidades activas", () => {
  const all = pickerGroups({ viewer: owner, skills: FACTORY_SKILLS });
  assert.equal(all.at(-1)?.label, "Tus habilidades");
  const found = pickerGroups({ viewer: owner, skills: FACTORY_SKILLS, query: "PORCENTAJE origen" });
  assert.deepEqual(found.flatMap((g) => g.items).map((i) => i.kind === "template" ? i.template.id : i.skill.id), ["origen-contactos"]);
  const luna = pickerGroups({ viewer: owner, skills: [], agent: "ventas" }).flatMap((g) => g.items);
  assert.ok(luna.length > 0 && luna.every((i) => i.kind === "template" && i.template.agent === "ventas"));
  assert.deepEqual(pickerGroups({ viewer: owner, skills: FACTORY_SKILLS.map((s) => ({ ...s, enabled: false })), query: "zzz" }), []);
});

test("el hueco de una plantilla queda localizado para escribir encima", () => {
  const t = TEMPLATES.find((x) => x.id === "preparar-llamada")!;
  const gap = firstBlank(t.prompt)!;
  assert.equal(t.prompt.slice(gap.start, gap.end), "[persona o empresa]");
});
