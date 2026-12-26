import assert from "node:assert/strict";
import test from "node:test";
import {
  ALL_PERMISSIONS,
  canManageTeam,
  firstAllowedPath,
  hasPermission,
  isPublicApiPath,
  normalizePermissions,
  resolveRouteAccess,
  sanitizePermissions,
} from "./permissions.ts";

test("OWNER and ADMIN always have every module", () => {
  assert.deepEqual(normalizePermissions({ crm: false }, "OWNER"), { ...ALL_PERMISSIONS, agency: true });
  assert.deepEqual(normalizePermissions({ mail: false }, "ADMIN"), ALL_PERMISSIONS);
  assert.equal(hasPermission("OWNER", { crm: false }, "vault"), true);
  assert.equal(canManageTeam("ADMIN"), true);
  assert.equal(canManageTeam("MEMBER"), false);
});

test("MEMBER only gets explicit module flags", () => {
  const perms = sanitizePermissions({ content: true, vault: "yes" });
  assert.equal(perms.content, true);
  assert.equal(perms.vault, false);
  assert.equal(hasPermission("MEMBER", perms, "content"), true);
  assert.equal(hasPermission("MEMBER", perms, "mail"), false);
});

test("legacy sessions without role stay unblocked", () => {
  assert.equal(hasPermission(undefined, undefined, "mail"), true);
  assert.equal(canManageTeam(undefined), true);
});

test("route access maps pages and APIs to modules", () => {
  assert.deepEqual(resolveRouteAccess("/contenido"), { kind: "module", module: "content" });
  assert.deepEqual(resolveRouteAccess("/settings/equipo"), { kind: "team" });
  assert.deepEqual(resolveRouteAccess("/profile"), { kind: "auth" });
  assert.deepEqual(resolveRouteAccess("/api/content/clients"), { kind: "module", module: "content" });
  assert.deepEqual(resolveRouteAccess("/api/clients/abc/vault"), { kind: "module", module: "vault" });
  assert.deepEqual(resolveRouteAccess("/api/vault/clients"), { kind: "module", module: "vault" });
  assert.deepEqual(resolveRouteAccess("/api/emails"), { kind: "module", module: "mail" });
  assert.deepEqual(resolveRouteAccess("/api/members"), { kind: "team" });
  assert.deepEqual(resolveRouteAccess("/api/cron/content-reminders"), { kind: "public" });
  assert.deepEqual(resolveRouteAccess("/login"), { kind: "public" });
  assert.equal(isPublicApiPath("/api/auth/register"), true);
  assert.equal(isPublicApiPath("/api/bot/daily"), true);
});

test("first allowed path follows module order", () => {
  assert.equal(firstAllowedPath("MEMBER", { content: true }), "/contenido/general");
  assert.equal(firstAllowedPath("OWNER", ALL_PERMISSIONS), "/");
});

test("Granola: citas y estado en CRM, conexión MCP en Ajustes, cron público con secreto propio", () => {
  assert.deepEqual(resolveRouteAccess("/api/granola/sync"), { kind: "module", module: "crm" });
  assert.deepEqual(resolveRouteAccess("/api/granola/config"), { kind: "module", module: "crm" });
  assert.deepEqual(resolveRouteAccess("/api/granola/notes/abc"), { kind: "module", module: "crm" });
  assert.deepEqual(resolveRouteAccess("/api/granola/mcp/connect"), { kind: "module", module: "settings" });
  assert.deepEqual(resolveRouteAccess("/api/granola/mcp/callback"), { kind: "module", module: "settings" });
  assert.deepEqual(resolveRouteAccess("/api/appointments/x/granola"), { kind: "module", module: "crm" });
  assert.deepEqual(resolveRouteAccess("/api/cron/granola"), { kind: "public" });
  assert.deepEqual(resolveRouteAccess("/api/appointments/x/suggestions"), { kind: "module", module: "crm" });
  assert.deepEqual(resolveRouteAccess("/api/appointments/x/suggestions/y"), { kind: "module", module: "crm" });
  assert.deepEqual(resolveRouteAccess("/appointments/x"), { kind: "module", module: "crm" });
});

test("IA: claves en Ajustes (módulo settings) y lista de modelos con el asistente", () => {
  assert.deepEqual(resolveRouteAccess("/api/settings/ai-keys"), { kind: "module", module: "settings" });
  assert.deepEqual(resolveRouteAccess("/api/ai/models"), { kind: "module", module: "assistant" });
});

test("la landing en / y /demo son públicas; el panel CRM se decide en la page", () => {
  assert.deepEqual(resolveRouteAccess("/"), { kind: "public" });
  assert.deepEqual(resolveRouteAccess("/demo"), { kind: "public" });
  assert.deepEqual(resolveRouteAccess("/api/public/demo"), { kind: "public" });
  assert.notDeepEqual(resolveRouteAccess("/demo/otra"), { kind: "public" }, "solo /demo exacto es público");
  assert.notDeepEqual(resolveRouteAccess("/appointments"), { kind: "public" });
});

test("el panel de clientes: OWNER siempre; ADMIN y MEMBER solo si el dueño lo asigna", () => {
  assert.equal(hasPermission("OWNER", {}, "agency"), true);
  assert.equal(hasPermission("ADMIN", normalizePermissions({}, "ADMIN"), "agency"), false);
  assert.equal(hasPermission("ADMIN", normalizePermissions({ agency: true }, "ADMIN"), "agency"), true);
  assert.equal(hasPermission("MEMBER", normalizePermissions({}, "MEMBER"), "agency"), false);
  assert.equal(hasPermission("MEMBER", normalizePermissions({ agency: true }, "MEMBER"), "agency"), true);
  assert.equal(hasPermission(null, null, "agency"), false);
});

test("Social Hub: /api/social/** exige el módulo content; los avisos de Meta son públicos", () => {
  for (const p of ["/api/social/accounts", "/api/social/media/presign", "/api/social/usage", "/api/social/posts/abc/publish"]) {
    assert.deepEqual(resolveRouteAccess(p), { kind: "module", module: "content" }, p);
  }
  assert.deepEqual(resolveRouteAccess("/api/public/social/meta/deauthorize"), { kind: "public" });
  assert.deepEqual(resolveRouteAccess("/api/public/social/meta/data-deletion"), { kind: "public" });
  assert.notDeepEqual(resolveRouteAccess("/api/socialx"), { kind: "module", module: "content" }, "el prefijo respeta el límite de segmento");
  assert.deepEqual(resolveRouteAccess("/contenido/social"), { kind: "module", module: "content" });
});

test("las tres páginas legales son públicas por ruta exacta, nada más", () => {
  for (const p of ["/privacidad", "/terminos", "/eliminacion-de-datos"]) {
    assert.deepEqual(resolveRouteAccess(p), { kind: "public" }, p);
    assert.notDeepEqual(resolveRouteAccess(`${p}/otra`), { kind: "public" }, `${p}/otra`);
    assert.notDeepEqual(resolveRouteAccess(`${p}x`), { kind: "public" }, `${p}x`);
  }
  assert.notDeepEqual(resolveRouteAccess("/privacidad-interna"), { kind: "public" });
});

test("vistas de Inicio: la API de dashboard-views pertenece al módulo crm", () => {
  assert.deepEqual(resolveRouteAccess("/api/dashboard-views"), { kind: "module", module: "crm" });
  assert.deepEqual(resolveRouteAccess("/api/dashboard-views/abc"), { kind: "module", module: "crm" });
  assert.deepEqual(resolveRouteAccess("/api/dashboard-views/active"), { kind: "module", module: "crm" });
});
