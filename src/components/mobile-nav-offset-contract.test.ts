import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// La cápsula inferior va pegada abajo: la zona segura del iPhone (~34 px) no se suma entera, para que no flote alta.
test("el nav móvil resta 12 px a la zona segura y deja al menos 8 px", () => {
  const src = readFileSync(new URL("./MobileBottomTabBar.tsx", import.meta.url), "utf8");
  assert.match(src, /pb-\[max\(0\.5rem,calc\(env\(safe-area-inset-bottom\)-0\.75rem\)\)\]/);
  assert.doesNotMatch(src, /pb-\[max\(0\.75rem,env\(safe-area-inset-bottom\)\)\]/);
});
