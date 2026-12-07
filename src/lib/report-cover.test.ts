import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { BG_PATTERNS, COVER_TEMPLATES, coverOps as rawCoverOps, patternOps as rawPatternOps, wrapName } from "./report-cover.ts";

type Loose = { k: string; text?: string; slot?: string; opacity?: number };
const coverOps = (i: Parameters<typeof rawCoverOps>[0]) => rawCoverOps(i) as unknown as Loose[];
const patternOps = (...a: Parameters<typeof rawPatternOps>) => rawPatternOps(...a) as unknown as Loose[];

const base = {
  template: "clasica" as const, pattern: "ninguno" as const, patternColor: "#3545D6", patternOpacity: 0.15,
  primary: "#3545D6", accent: "#C8FE37", ink: "#0B0B18", onPrimary: "#FFFFFF", agencyName: "Noxy Digital", showAgencyLogo: true,
  clientName: "Café Luna", periodLabel: "los últimos 30 días", dateLabel: "7 de diciembre de 2026",
  kpis: [{ label: "Vistas", value: "8.4 mil" }, { label: "Videos", value: "12" }],
};

test("cada plantilla trae fondo, hueco del cliente, nombre, periodo y cifras", () => {
  for (const { id } of COVER_TEMPLATES as { id: "clasica" }[]) {
    const ops = coverOps({ ...base, template: id });
    const texts = ops.filter((o) => o.k === "text").map((o) => o.text ?? "");
    assert.equal(ops[0].k, "rect", id);
    assert.ok(ops.some((o) => o.k === "logo" && o.slot === "client"), id);
    assert.ok(texts.includes("Café Luna"), id);
    assert.ok(texts.some((t) => t.startsWith("Los últimos 30 días")), id);
    assert.ok(texts.includes("8.4 mil"), id);
    for (const o of ops) if (o.opacity != null) assert.ok(o.opacity >= 0 && o.opacity <= 1);
  }
});

test("sin logo de agencia: su nombre ocupa su lugar (o queda en el pie)", () => {
  const ops = coverOps({ ...base, showAgencyLogo: false });
  assert.ok(!ops.some((o) => o.k === "logo" && o.slot === "agency"));
  assert.ok(ops.some((o) => o.k === "text" && o.text === "Noxy Digital"));
});

test("gráficos de fondo: todos dibujan algo, con el color y la opacidad elegidos; sin opacidad, nada", () => {
  for (const { id } of BG_PATTERNS as { id: "circulos" | "ninguno" }[]) {
    const ops = patternOps(id, "#FF0000", 0.2);
    if (id === "ninguno") { assert.equal(ops.length, 0); continue; }
    assert.ok(ops.length > 0, id);
    assert.ok(ops.every((o) => o.opacity != null && o.opacity <= 0.2), id);
  }
  assert.equal(patternOps("circulos", "#FF0000", 0).length, 0);
  assert.ok(patternOps("circulos", "#FF0000", 5).every((o) => o.opacity! <= 1));
});

test("el nombre largo se corta en dos líneas como mucho", () => {
  assert.deepEqual(wrapName("Café Luna", 34, 174), ["Café Luna"]);
  const long = wrapName("Fundación para el desarrollo sostenible de la península de Yucatán y el Caribe mexicano", 34, 174);
  assert.equal(long.length, 2);
  assert.ok(long[1].endsWith("…"));
});
