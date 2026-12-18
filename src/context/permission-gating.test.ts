import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Los contextos son de cliente y el runner de node no los resuelve: el contrato se comprueba sobre el código fuente.
const emailSync = readFileSync(new URL("./EmailSyncContext.tsx", import.meta.url), "utf8");
const kb = readFileSync(new URL("./KbContext.tsx", import.meta.url), "utf8");

test("#12 la sincronización de correo al abrir el CRM solo corre con permiso «mail»", () => {
  assert.match(emailSync, /hasPermission\(role, permissions, "mail"\)/);
  assert.match(emailSync, /const activeKey = inCrm && canMail \? sessionKey : null;/);
});

test("#12 el árbol de documentos no se pide al servidor sin permiso «kb»", () => {
  assert.match(kb, /hasPermission\([^)]*, "kb"\)/);
  assert.match(kb, /if \(!canKb\) \{\s*setRootLoading\(false\);\s*return;\s*\}/);
});
