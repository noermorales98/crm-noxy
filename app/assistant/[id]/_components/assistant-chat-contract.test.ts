import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const inputSource = readFileSync(new URL("./ChatInput.tsx", import.meta.url), "utf8");
const retrySource = readFileSync(new URL("./RetryDialog.tsx", import.meta.url), "utf8");
const actionSource = readFileSync(new URL("../../../../src/components/ai/ActionCard.tsx", import.meta.url), "utf8");
const waitingSource = readFileSync(new URL("./ThinkingStatus.tsx", import.meta.url), "utf8");
const bubbleSource = readFileSync(new URL("./MessageBubble.tsx", import.meta.url), "utf8");
const markdownSource = readFileSync(new URL("../../../../src/components/ai/AssistantMarkdown.tsx", import.meta.url), "utf8");
const globals = readFileSync(new URL("../../../globals.css", import.meta.url), "utf8");
const viewSource = readFileSync(new URL("./ChatView.tsx", import.meta.url), "utf8");
const chatStyles = readFileSync(new URL("../assistant-chat.module.css", import.meta.url), "utf8");
const newExperienceStyles = readFileSync(
  new URL("../../new/assistant-new.module.css", import.meta.url),
  "utf8",
);

test("existing chats use the approved simplified composer", () => {
  assert.match(inputSource, /AnimatedSendButton/);
  assert.doesNotMatch(inputSource, /preferredKey|onKeyChange|K\{preferredKey\}/);
  // El modelo se elige en «Ajustes del asistente», no en la caja.
  assert.doesNotMatch(inputSource, /ModelSelector/);
  assert.match(inputSource, /TemplatePicker/);
  assert.match(inputSource, /Detener generación/);
});

test("en el móvil el hueco de la barra de inicio se cuenta una sola vez, en la carcasa", () => {
  const shell = readFileSync(new URL("../../../../src/components/DashboardShell.tsx", import.meta.url), "utf8");
  assert.match(shell, /isAssistant \? "pb-\[max\(0\.5rem,calc\(env\(safe-area-inset-bottom\)-0\.75rem\)\)\] lg:pb-0"/);
  const rule = /\.composerOuter:not\(\.composerInline\) \{([^}]*margin-bottom[^}]*)\}/.exec(chatStyles)?.[1];
  assert.match(rule ?? "", /margin-bottom: 0;/);
  assert.doesNotMatch(rule ?? "", /env\(/);
});

test("el aviso de IA es corto", () => {
  assert.match(inputSource, /Revisa toda la información de IA/);
  assert.doesNotMatch(inputSource, /puede equivocarse/);
});

test("the redesign preserves message capabilities", () => {
  assert.match(bubbleSource, /AssistantMarkdown/);
  assert.match(markdownSource, /ReactMarkdown/);
  assert.match(markdownSource, /ActionBlock/);
  assert.match(markdownSource, /ChartBlock/);
  assert.match(bubbleSource, /RetryDialog/);
  assert.match(bubbleSource, /handleCopy/);
  assert.match(bubbleSource, /setFullscreen/);
  assert.doesNotMatch(viewSource, /PixelGrid/);
  assert.match(viewSource, /presentation="soft-card"/);
});

test("the fullscreen response has modal semantics", () => {
  assert.match(bubbleSource, /role="dialog"/);
  assert.match(bubbleSource, /aria-modal="true"/);
  assert.match(bubbleSource, /aria-label="Respuesta del asistente en pantalla completa"/);
});

test("the animated send button owns its styles in every assistant experience", () => {
  for (const className of [
    "sendButton",
    "sendHalo",
    "sendFallbackBorder",
    "sendRing",
    "sendInner",
    "sendDots",
    "sendShine",
    "arrowRest",
    "arrowCycle",
    "arrowOutgoing",
    "arrowIncoming",
  ]) {
    assert.match(newExperienceStyles, new RegExp(`(?:^|\\n)\\.${className}(?:[\\s,:.{]|$)`));
    assert.doesNotMatch(newExperienceStyles, new RegExp(`\\.experience\\s+\\.${className}`));
  }
  assert.doesNotMatch(chatStyles, /\.sendControl[^\n{]*nth-child|\.sendControl[^\n{]*>\s*span/);
});

// Contraste WCAG entre dos colores #RRGGBB.
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
/** Color claro de un token de globals.css. */
function token(value: string | undefined): string {
  const name = /^var\((--[\w-]+)\)$/.exec(value ?? "")?.[1];
  assert.ok(name, `se esperaba un token y hay «${value}»`);
  const hex = new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`).exec(globals)?.[1];
  assert.ok(hex, `${name} no está en globals.css`);
  return hex;
}
const CHAT_BG = token("var(--color-surface-app)");
/** Valor de una propiedad en cualquier bloque de la regla con ese selector (puede repetirse o ir agrupado). */
function ruleProp(selector: string, prop: string): string | undefined {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const blocks = new RegExp(`(?:^|\\n)${esc}\\s*(?:,[^{]*)?\\{([^}]*)\\}`, "g");
  for (const m of chatStyles.matchAll(blocks)) {
    const v = new RegExp(`${prop}:\\s*([^;]+);`).exec(m[1])?.[1].trim();
    if (v) return v;
  }
  return undefined;
}

test("the chat follows the theme: tokens only, no glass, no text under 12px", () => {
  assert.doesNotMatch(chatStyles, /#[0-9A-Fa-f]{3,8}\b/);
  assert.doesNotMatch(chatStyles, /backdrop-filter/);
  for (const [, size] of chatStyles.matchAll(/font-size:\s*(\d+)px/g)) assert.ok(Number(size) >= 12, `texto de ${size}px`);
});

test("portaled and retry controls retain scoped accessibility styles", () => {
  assert.match(chatStyles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.fullscreenBackdrop/);
  assert.match(retrySource, /styles\.retryOption/);
  // El foco visible existe y su color contrasta al menos 3:1 con el fondo (WCAG 1.4.11).
  const focus = /\.retryOption:focus-visible[^{]*\{[^}]*outline:\s*\d+px solid (var\([^)]+\))/.exec(chatStyles)?.[1];
  assert.ok(contrast(token(focus), CHAT_BG) >= 3);
});

test("metadata keeps readable contrast and touch targets", () => {
  // Texto secundario: al menos 4.5:1 sobre el fondo del chat (WCAG 1.4.3).
  for (const selector of [".emptyCopy", ".disclaimer", ".metaButton", ".iconButton"]) {
    const ratio = contrast(token(ruleProp(selector, "color")), CHAT_BG);
    assert.ok(ratio >= 4.5, `${selector} con poco contraste: ${ratio.toFixed(2)}`);
  }
  // 44 px en teléfono; la regla de 1024 px los baja a 40 en ordenador.
  for (const selector of [".metaButton", ".iconButton"]) {
    assert.equal(ruleProp(selector, "min-height"), "44px");
    assert.equal(ruleProp(selector, "min-width"), "44px");
  }
});

test("a failed or stopped answer says so next to what was already written", () => {
  assert.match(viewSource, /PROBLEM\.stopped/);
  assert.match(viewSource, /PROBLEM\.cut/);
  assert.match(viewSource, /PROBLEM\.unanswered/);
  assert.match(bubbleSource, /note\.text/);
});

test("cards that run by themselves only run in an answer written on this screen", () => {
  assert.match(actionSource, /useContext\(AnswerScopeContext\)/);
  assert.match(actionSource, /!fresh/);
  // Un reintento no es «fresh»: repetiría la tarea o el borrador.
  assert.equal(viewSource.match(/fresh: true/g)?.length, 1);
});

test("the waiting state is honest and still with reduced motion", () => {
  assert.match(waitingSource, /waitingStatus/);
  assert.match(chatStyles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.thinkingLines i/);
});
