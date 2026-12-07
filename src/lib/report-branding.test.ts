import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { DEFAULT_BRANDING, hexToRgb, initials, isImageLink, isLogo, parseBranding, parseClientMark, patternHex, textOn, tint } from "./report-branding.ts";

test("la marca guardada se valida campo a campo", () => {
  assert.deepEqual(parseBranding(null), DEFAULT_BRANDING);
  assert.deepEqual(parseBranding("{roto"), DEFAULT_BRANDING);
  const b = parseBranding(JSON.stringify({ primary: "#112233", accent: "rojo", agencyName: "Mi agencia", agencyLogo: "javascript:alert(1)" }));
  assert.equal(b.primary, "#112233");
  assert.equal(b.accent, DEFAULT_BRANDING.accent);
  assert.equal(b.agencyName, "Mi agencia");
  assert.equal(b.agencyLogo, null);
});

test("solo acepta logos de imagen en data URL y con tope", () => {
  assert.equal(isLogo("data:image/png;base64,iVBORw0KGgo="), true);
  assert.equal(isLogo("data:image/svg+xml;base64,PHN2Zz4="), false);
  assert.equal(isLogo("https://x.com/logo.png"), false);
  assert.equal(isLogo(`data:image/png;base64,${"A".repeat(800_000)}`), false);
});

test("colores: texto legible, mezcla con blanco e iniciales", () => {
  assert.equal(textOn("#3545D6"), "#FFFFFF");
  assert.equal(textOn("#C8FE37"), "#0B0B18");
  assert.deepEqual(hexToRgb("#3545D6"), [53, 69, 214]);
  assert.deepEqual(tint("#000000", 0.5), [128, 128, 128]);
  assert.equal(initials("Noxy Digital"), "ND");
  assert.equal(initials("luna"), "LU");
  assert.equal(initials("  "), "?");
});

test("plantilla, gráficos de fondo y modo de logo se validan; un logo antiguo pasa a «custom»", () => {
  const b = parseBranding(JSON.stringify({ template: "dividida", pattern: "ondas", patternColor: "accent", patternOpacity: 3, agencyLogo: "data:image/png;base64,iVBORw0KGgo=" }));
  assert.equal(b.template, "dividida");
  assert.equal(b.pattern, "ondas");
  assert.equal(b.patternOpacity, 0.6);
  assert.equal(b.agencyLogoMode, "custom");
  assert.equal(patternHex(b), b.accent);
  const bad = parseBranding(JSON.stringify({ template: "rara", pattern: "x", patternColor: "rojo", agencyLogoMode: "otro", noxyColor: "azul" }));
  assert.equal(bad.template, "clasica");
  assert.equal(bad.pattern, DEFAULT_BRANDING.pattern);
  assert.equal(bad.patternColor, "primary");
  assert.equal(bad.agencyLogoMode, "noxy");
  assert.equal(bad.noxyColor, "auto");
});

test("marca del cliente: iniciales, icono conocido o imagen válida", () => {
  assert.deepEqual(parseClientMark(null), { mode: "initials" });
  assert.deepEqual(parseClientMark("data:image/png;base64,iVBORw0KGgo="), { mode: "image", image: "data:image/png;base64,iVBORw0KGgo=" });
  assert.deepEqual(parseClientMark(JSON.stringify({ mode: "icon", icon: "Coffee02Icon" })), { mode: "icon", icon: "Coffee02Icon" });
  assert.deepEqual(parseClientMark(JSON.stringify({ mode: "icon", icon: "NoExiste" })), { mode: "initials" });
  assert.deepEqual(parseClientMark("{roto"), { mode: "initials" });
  assert.equal(isImageLink("https://marca.com/logo.png"), true);
  assert.equal(isImageLink("javascript:alert(1)"), false);
});
