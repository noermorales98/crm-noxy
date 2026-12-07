import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { explainPost } from "./post-story.ts";

test("explica alcance, vistas, interacción frente a la media y acciones", () => {
  const lines = explainPost({ views: 3000, reach: 1200, shares: 20, saves: 16, comments: 4, engagementPct: 3 }, 2);
  assert.match(lines[0], /Llegó a 1,200 personas, que lo vieron 3,000 veces/);
  assert.match(lines[1], /3 lo compartieron o guardaron: por encima de lo normal/);
  assert.equal(lines[2], "20 lo enviaron a alguien, 16 lo guardaron para después y 4 comentaron.");
});

test("sin cifras lo dice en lugar de inventar", () => {
  assert.match(explainPost({ views: null, reach: null, engagementPct: null }, null)[0], /Aún no hay cifras/);
  assert.match(explainPost({ views: 10, reach: null, engagementPct: 1 }, 2)[1], /por debajo de lo normal/);
});
