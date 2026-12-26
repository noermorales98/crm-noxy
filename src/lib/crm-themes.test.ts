import assert from "node:assert/strict";
import test from "node:test";
import { CRM_THEMES, DEFAULT_CRM_THEME_ID, actionInk, actionInkHover, contrastRatio, crmThemeCssVariables, isCrmThemeId, navActiveInk, resolveCrmTheme, type CrmThemeTokens } from "./crm-themes.ts";

const TOKEN_KEYS: Array<keyof CrmThemeTokens> = [
  "surfaceApp",
  "surfaceSidebar",
  "surfaceElevated",
  "textPrimary",
  "textSecondary",
  "textPlaceholder",
  "navActive",
  "navHover",
  "borderSubtle",
  "actionPrimary",
  "actionPrimaryForeground",
  "actionSecondary",
  "focus",
  "highlight",
];

test("ships nineteen unique light themes including the requested Obsidian palette", () => {
  assert.equal(CRM_THEMES.length, 19);
  assert.equal(new Set(CRM_THEMES.map(({ id }) => id)).size, 19);
  assert.ok(CRM_THEMES.every(({ isDark }) => isDark === false));

  const obsidian = resolveCrmTheme("noxy-obsidian");
  assert.equal(obsidian.tokens.actionPrimary, "#0B0B18");
  assert.equal(obsidian.tokens.surfaceApp, "#FFFFFF");
});

test("validates stable identifiers and resolves unknown values to Noxy Indigo", () => {
  assert.equal(DEFAULT_CRM_THEME_ID, "noxy-indigo");
  assert.equal(isCrmThemeId("noxy-lime"), true);
  assert.equal(isCrmThemeId("dark"), false);
  assert.equal(isCrmThemeId(null), false);
  assert.equal(resolveCrmTheme("removed-theme").id, DEFAULT_CRM_THEME_ID);
});

test("every theme exposes the complete semantic token contract and CSS variables", () => {
  for (const theme of CRM_THEMES) {
    for (const key of TOKEN_KEYS) {
      assert.match(theme.tokens[key], /^#[0-9A-F]{6}$/i, `${theme.id}.${key}`);
    }
    assert.equal(theme.swatches.length, 4, `${theme.id} should expose four preview swatches`);

    const css = crmThemeCssVariables(theme);
    assert.equal(css["--color-surface-app"], theme.tokens.surfaceApp);
    assert.equal(css["--surface-app"], theme.tokens.surfaceApp);
    assert.equal(css["--color-action-primary-foreground"], theme.tokens.actionPrimaryForeground);
    assert.equal(css["--action-primary-foreground"], theme.tokens.actionPrimaryForeground);
  }
});

test("theme text and primary actions meet WCAG AA contrast", () => {
  for (const { id, tokens } of CRM_THEMES) {
    for (const surface of [tokens.surfaceApp, tokens.surfaceSidebar, tokens.surfaceElevated]) {
      assert.ok(contrastRatio(tokens.textPrimary, surface) >= 4.5, `${id}: primary text on ${surface}`);
    }
    for (const surface of [tokens.surfaceApp, tokens.surfaceElevated]) {
      assert.ok(contrastRatio(tokens.textSecondary, surface) >= 4.5, `${id}: secondary text on ${surface}`);
    }
    for (const action of [tokens.actionPrimary, tokens.actionSecondary]) {
      assert.ok(
        contrastRatio(tokens.actionPrimaryForeground, action) >= 4.5,
        `${id}: primary foreground on ${action}`,
      );
    }
    assert.ok(contrastRatio(tokens.focus, tokens.surfaceElevated) >= 3, `${id}: focus indicator`);
  }
});

test("light frame pairs meet WCAG AA in every theme", () => {
  for (const theme of CRM_THEMES) {
    const { id, tokens } = theme;
    // Marco claro: texto secundario e iconos sobre el fondo del marco.
    assert.ok(contrastRatio(tokens.textSecondary, tokens.surfaceSidebar) >= 4.5, `${id}: secondary text on frame`);
    // Destino activo (escalera de acento): su tinta sobre la pastilla navActive del tema.
    const ink = navActiveInk(theme);
    assert.ok(contrastRatio(ink, tokens.navActive) >= 4.5, `${id}: active ink ${ink} on the nav-active pill`);
    // La tinta es la acción del tema cuando llega a AA sobre la pastilla; si no, el texto principal
    // (regla de pares de DESIGN.md: Azul Recuerdo y Lima siempre con Obsidiana).
    const actionPasses = contrastRatio(tokens.actionPrimary, tokens.navActive) >= 4.5;
    assert.equal(ink, actionPasses ? tokens.actionPrimary : tokens.textPrimary, `${id}: active ink choice`);
    // La tinta llega al shell como variable CSS del tema.
    assert.equal((crmThemeCssVariables(theme) as Record<string, string>)["--nav-active-ink"], ink, `${id}: --nav-active-ink`);
    // Foco visible también sobre el marco.
    assert.ok(contrastRatio(tokens.focus, tokens.surfaceSidebar) >= 3, `${id}: focus on frame`);
  }
});

test("la tinta de acción (texto, enlaces e iconos) llega a AA en todas las superficies de cada tema", () => {
  for (const theme of CRM_THEMES) {
    const { id, tokens } = theme;
    const ink = actionInk(theme);
    for (const surface of [tokens.surfaceApp, tokens.surfaceSidebar, tokens.surfaceElevated, tokens.navActive, tokens.navHover]) {
      assert.ok(contrastRatio(ink, surface) >= 4.5, `${id}: tinta ${ink} sobre ${surface} = ${contrastRatio(ink, surface).toFixed(2)}`);
    }
    // Un paso más oscura al pasar el puntero, sin perder contraste.
    assert.ok(contrastRatio(actionInkHover(theme), tokens.surfaceElevated) >= contrastRatio(ink, tokens.surfaceElevated), `${id}: hover`);
    const css = crmThemeCssVariables(theme) as Record<string, string>;
    assert.equal(css["--color-action-ink"], ink);
    assert.equal(css["--action-ink"], ink);
    assert.equal(css["--color-action-ink-hover"], actionInkHover(theme));
  }
});

test("Lima y Azul Recuerdo conservan su matiz en la tinta: oscurecen su color, no lo cambian por gris", () => {
  const lime = actionInk(resolveCrmTheme("noxy-lime"));
  const memory = actionInk(resolveCrmTheme("noxy-memory"));
  assert.notEqual(lime, "#C8FE37");
  assert.notEqual(memory, "#7F96F9");
  // Lima sigue siendo verdosa (G domina) y Recuerdo azulada (B domina).
  const [lr, lg, lb] = [1, 3, 5].map((i) => Number.parseInt(lime.slice(i, i + 2), 16));
  const [mr, mg, mb] = [1, 3, 5].map((i) => Number.parseInt(memory.slice(i, i + 2), 16));
  assert.ok(lg > lr && lg > lb);
  assert.ok(mb > mr && mb > mg);
});

test("el color de acción original sigue valiendo para botones (fondo con su texto encima)", () => {
  for (const { id, tokens } of CRM_THEMES) {
    assert.ok(contrastRatio(tokens.actionPrimaryForeground, tokens.actionPrimary) >= 4.5, `${id}: texto del botón`);
  }
});

test("every theme's primary action reads as enabled: it never reuses the secondary text or placeholder colour", () => {
  for (const theme of CRM_THEMES) {
    const primary = theme.tokens.actionPrimary.toLowerCase();
    assert.notEqual(primary, theme.tokens.textSecondary.toLowerCase(), `${theme.id}: primary equals secondary text`);
    assert.notEqual(primary, theme.tokens.textPlaceholder.toLowerCase(), `${theme.id}: primary equals placeholder`);
  }
});

// Tema oscuro (petición de la dueña, 2026-12-20): el lima chillón (#C8FE37) cansa sobre fondo oscuro y el texto del chip
// salía blanco sobre lima. En oscuro el resalte es el verde de las barras de pipeline y el texto del chip es Obsidiana (DESIGN.md: «siempre con Obsidiana»).
import { darkTheme } from "./crm-themes.ts";
import { readFileSync } from "node:fs";

const BRIGHT_LIME = "#C8FE37";
const OBSIDIAN_INK = "#0B0B18";

test("en tema oscuro el resalte es el verde de las barras de pipeline (no el lima chillón), con texto obsidiana legible", () => {
  const light = resolveCrmTheme(DEFAULT_CRM_THEME_ID);
  assert.equal(light.tokens.highlight, BRIGHT_LIME);
  for (const theme of CRM_THEMES) {
    const dark = darkTheme(theme).tokens.highlight;
    assert.equal(dark, "#10B981", `${theme.id}: no es el verde de las barras de pipeline`);
    assert.ok(contrastRatio(OBSIDIAN_INK, dark) >= 7, `${theme.id}: contraste obsidiana/lima oscuro ${contrastRatio(OBSIDIAN_INK, dark).toFixed(2)} < 7`);
    assert.ok(contrastRatio(OBSIDIAN_INK, dark) < contrastRatio(OBSIDIAN_INK, BRIGHT_LIME), `${theme.id}: no es más apagado`);
  }
});

test("el chip de énfasis (lima) lleva siempre texto obsidiana, no el color de texto del tema", () => {
  const chip = readFileSync(new URL("../components/ui/Chip.tsx", import.meta.url), "utf8");
  assert.match(chip, /hot: "bg-highlight text-brand-obsidian"/);
});

test("el botón flotante (fondo texto-primario, icono fondo-de-la-app) se lee en todos los temas, claros y oscuros", () => {
  for (const theme of CRM_THEMES) {
    for (const t of [theme, darkTheme(theme)]) {
      const ratio = contrastRatio(t.tokens.surfaceApp, t.tokens.textPrimary);
      assert.ok(ratio >= 4.5, `${t.id}${t.isDark ? " (oscuro)" : ""}: icono/botón ${ratio.toFixed(2)} < 4.5`);
    }
  }
});

test("Nítido conserva su azul en modo oscuro aunque su botón claro sea casi negro", () => {
  const crisp = resolveCrmTheme("noxy-crisp");
  assert.equal(crisp.tokens.actionPrimary, "#1F1F1F");
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(darkTheme(crisp).tokens.actionPrimary.slice(i, i + 2), 16));
  assert.ok(b > g && g > r && b - r > 80, "la acción oscura no es azul");
});
