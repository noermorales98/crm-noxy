import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error node --test carga el .ts directo
import { engagement, hasInsightsScope, isDue } from "./metrics-rules.ts";

const D = 86_400_000;
const pub = new Date("2026-11-01T10:00:00Z");
const at = (days: number) => new Date(pub.getTime() + days * D);

test("una publicación nunca medida toca medirla", () => assert.equal(isDue(pub, null, at(0)), true));
test("recién medida y sin hito nuevo: no toca", () => assert.equal(isDue(pub, at(0.5), at(0.9)), false));
test("pasó el hito de 24 h desde la última medición: toca", () => assert.equal(isDue(pub, at(0.5), at(1.1)), true));
test("medida después del hito de 3 días: no toca hasta el de 7", () => {
  assert.equal(isDue(pub, at(3.2), at(5)), false);
  assert.equal(isDue(pub, at(3.2), at(7.1)), true);
});
test("pasados los 30 días y medida tras el último hito: no se vuelve a medir", () => {
  assert.equal(isDue(pub, at(30.5), at(90)), false);
  assert.equal(isDue(pub, at(30.5), at(400)), false);
});
test("antigua y sin medir se mide una vez", () => assert.equal(isDue(pub, null, at(200)), true));

const n = (o: Record<string, number | null>) => ({ views: null, reach: null, likes: null, comments: null, saves: null, shares: null, interactions: null, ...o });
test("engagement = interacciones / alcance en %", () => assert.equal(engagement(n({ reach: 200, interactions: 10 })), 5));
test("sin alcance o con alcance 0 no se inventa un cero", () => {
  assert.equal(engagement(n({ interactions: 10 })), null);
  assert.equal(engagement(n({ reach: 0, interactions: 10 })), null);
});
test("sin interacciones ni partes: null; con partes: las suma", () => {
  assert.equal(engagement(n({ reach: 100 })), null);
  assert.equal(engagement(n({ reach: 100, likes: 3, comments: 1 })), 4);
});
test("permiso de estadísticas por red", () => {
  assert.equal(hasInsightsScope("INSTAGRAM", "instagram_basic,instagram_manage_insights"), true);
  assert.equal(hasInsightsScope("FACEBOOK", "pages_show_list,read_insights"), true);
  assert.equal(hasInsightsScope("FACEBOOK", "instagram_manage_insights"), false);
  assert.equal(hasInsightsScope("INSTAGRAM", null), false);
  assert.equal(hasInsightsScope("TIKTOK", "read_insights"), false);
});

test("hito de 30 días: medida a los 7 y ya pasados 30, toca de nuevo", () => {
  assert.equal(isDue(pub, at(7.5), at(31)), true);
  assert.equal(isDue(pub, at(7.5), at(29)), false);
});
test("límites exactos: el hito cuenta justo en su instante y una medición hecha justo en el hito ya lo cubre", () => {
  assert.equal(isDue(pub, at(0.5), at(1)), true);
  assert.equal(isDue(pub, at(1), at(2)), false);
});
test("engagement se redondea a 2 decimales", () => assert.equal(engagement(n({ reach: 3, interactions: 1 })), 33.33));
