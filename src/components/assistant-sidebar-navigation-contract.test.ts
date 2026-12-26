import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const sidebarSource = readFileSync(new URL("./Sidebar.tsx", import.meta.url), "utf8");
const navsSource = readFileSync(new URL("./context-navs.tsx", import.meta.url), "utf8");
const accountSource = readFileSync(new URL("./AccountMenu.tsx", import.meta.url), "utf8");

// AssistantNav vive en context-navs.tsx (ronda 3: la sidebar por modos no lleva ramas).
function sourceFrom(start: string): string {
  const startIndex = navsSource.indexOf(start);
  assert.notEqual(startIndex, -1, `Missing source marker: ${start}`);
  return navsSource.slice(startIndex);
}

function staticLinkTag(href: string): string {
  const tag = navsSource.match(new RegExp(`<Link\\b(?=[^>]*href="${href}")[^>]*>`))?.[0];
  assert.ok(tag, `Missing Link for ${href}`);
  return tag;
}

const assistantNavSource = sourceFrom("export function AssistantNav(");
const sidebarComponentSource = sidebarSource.slice(sidebarSource.indexOf("export default function Sidebar("));

// Lista plana por modos: cada destino cierra el panel flotante al navegar
// (chooseDestination → onNavigate). La barra fijada no se cierra: ver closeForNavigation.
test("mode destinations close the floating panel before navigating", () => {
  assert.match(sidebarComponentSource, /const chooseDestination = \(\) => \{[\s\S]*?onNavigate\?\.\(\);[\s\S]*?\};/);
  assert.match(sidebarComponentSource, /<NavLeaf[\s\S]*?chooseDestination\(\);[\s\S]*?\/>/);
});

// Ronda 3: el asistente usa la sidebar acoplada de siempre en escritorio; no hay fijar, soltar ni vistazo,
// y en móvil el menú es la hoja «Más» (no la sidebar de escritorio).
test("the assistant has no pin / hover-peek and the old drawer shell is gone", () => {
  assert.throws(() => readFileSync(new URL("./AssistantSidebarShell.tsx", import.meta.url), "utf8"), "AssistantSidebarShell.tsx is gone");
  const dashboard = readFileSync(new URL("./DashboardShell.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(dashboard, /useFloatingAssistantSidebar|AssistantSidebarShell/, "no separate assistant chrome");
  assert.match(dashboard, /<Sidebar \/>/, "docked sidebar on every route, /assistant included");
  assert.match(dashboard, /<MobileMoreSheet \/>/, "mobile menu is the bottom sheet");
});

test("assistant conversation destinations keep the floating panel open", () => {
  const newConversationLink = staticLinkTag("/assistant/new");
  assert.match(newConversationLink, /\bprefetch\b/);
  assert.doesNotMatch(newConversationLink, /onClick=\{onNavigate\}/);

  const conversationLink = assistantNavSource.match(/<Link\s+href=\{`\/assistant\/\$\{conv\.id\}`\}[\s\S]*?>/)?.[0];
  assert.ok(conversationLink, "Missing conversation Link");
  assert.doesNotMatch(conversationLink, /onClick=\{onNavigate\}/);

  // Borrar el chat abierto lleva a uno nuevo sin cerrar el panel (desde 2026-12-17 con confirmación en popup).
  assert.match(assistantNavSource, /if \(pathname === `\/assistant\/\$\{conv\.id\}`\) router\.push\("\/assistant\/new"\);/);
  assert.doesNotMatch(assistantNavSource, /if \(pathname === `\/assistant\/\$\{conv\.id\}`\)[^\n]*onNavigate/);
  assert.doesNotMatch(navsSource, /const createNew = \(\) =>/);
});

// Los destinos de cuenta viven en AccountMenu (header y pie de la sidebar); siguen cerrando el panel.
test("account-menu destinations and sign out close the menu and the floating panel", () => {
  assert.match(accountSource, /const choose = \(\) => \{[\s\S]*?setOpen\(false\);[\s\S]*?onNavigate\?\.\(\);[\s\S]*?\};/);
  // «Modelos de IA» salió del menú (crítica 2026-12-18, F9): vive en Ajustes.
  assert.doesNotMatch(accountSource, /href="\/settings\/ai-models"/);
  for (const href of ["/profile", "/settings", "/settings/equipo"]) {
    const tag = accountSource.match(new RegExp(`<Link\\b(?=[^>]*href="${href}")[^>]*>`))?.[0];
    assert.ok(tag, `Missing Link for ${href}`);
    assert.match(tag, /onClick=\{choose\}/);
  }
  assert.match(accountSource, /const handleSignOut = \(\) => \{[\s\S]*?onNavigate\?\.\(\);[\s\S]*?void signOut\(\);[\s\S]*?\};/);
  assert.match(accountSource, /onClick=\{handleSignOut\}/);
  assert.match(sidebarComponentSource, /<AccountMenu[\s\S]*?onNavigate=\{onNavigate\}/, "the sidebar passes its onNavigate");
});

test("assistant history exposes accessible loading and refresh feedback", () => {
  assert.match(assistantNavSource, /role="region"/);
  assert.match(assistantNavSource, /aria-busy=/);
  assert.match(assistantNavSource, /aria-hidden="true"/);
  assert.match(assistantNavSource, /role="status"/);
  assert.match(assistantNavSource, /No se pudo actualizar el historial/);
});

// 2026-12-26: con el menú de Contenido encima, el primer chat quedaba a mitad de pantalla.
test("on the assistant the sidebar shows only the chats, and the mode tab brings its menu back", () => {
  assert.match(sidebarComponentSource, /const showChats = onAssistant && canAssist && hasTabs && !collapsed && picked === null;/);
  assert.match(sidebarComponentSource, /\{showChats \? \([\s\S]*?onClick=\{openModeMenu\}[\s\S]*?Volver al menú de[\s\S]*?>Asistente<\/h2>[\s\S]*?<AssistantNav \/>[\s\S]*?\) : groups\.map\(/, "a visible way back to the menu");
  assert.match(sidebarComponentSource, /!showChats && shownRecents\.length > 0/, "no second history under the chats");
  assert.match(sidebarComponentSource, /if \(backToChats && isPlainClick\(event\)\) \{[^}]*setPicked\(null\);/, "the Asistente row returns to the chats");
  assert.doesNotMatch(sidebarComponentSource, /const chooseDestination = \(\) => \{[^}]*setPicked/, "opening a row in another tab keeps the menu");
  assert.match(sidebarComponentSource, /chatGotItsAddress && picked \? \{ \.\.\.picked, path: pathname \} : null/, "the first answer does not close the menu");
});

test("«Nuevo chat» also resets the screen when the address does not change", () => {
  assert.match(staticLinkTag("/assistant/new"), /onClick=\{announceNewChat\}/);
});

// 2026-12-26: «Buscar» y «Asistente» juntos saturaban la barra; ahora es un solo control que dice las dos cosas.
test("one control searches and asks, and names the assistant only for who can open it", () => {
  assert.match(sidebarComponentSource, /const searchLabel = canAssist \? "Buscar o preguntar" : "Buscar";/);
  assert.match(sidebarComponentSource, /truncate">\{searchLabel\}<\/span>/);
  assert.doesNotMatch(sidebarComponentSource, /assistantLink/);
  const spotlight = readFileSync(new URL("./SpotlightSearch.tsx", import.meta.url), "utf8");
  assert.match(spotlight, /!text\) \{\s*if \(canAsk\) add\("ask-open"/, "asking is the first option when it opens");
  const openAsk = spotlight.slice(spotlight.indexOf("const openAsk"), spotlight.indexOf("const askAi"));
  assert.match(openAsk, /show\(\{ name: "ask" \}\)/);
  assert.doesNotMatch(openAsk, /void ask\(/, "opening it sends nothing");
  assert.match(spotlight, /const question = canAsk && [^;]*!order && isQuestion\(text\) && !thread\.some/, "an order wins over a question, and an asked one is not resent");
});

test("the collapsed rail can start a new chat while in the assistant", () => {
  assert.match(sidebarComponentSource, /const railNewChat = collapsed && canAssist && onAssistant \?/);
  assert.match(sidebarComponentSource, /aria-label="Nuevo chat"[\s\S]*?announceNewChat\(event\)/, "it also empties a chat that is already open");
  assert.match(sidebarComponentSource, /\{searchButton\}\s*\{railNewChat\}/);
});

test("there is one search: the general one also finds the chats", () => {
  assert.doesNotMatch(assistantNavSource, /type="search"|Buscar en tus chats/);
});
