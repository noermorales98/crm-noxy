import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { LEGAL_PAGES, LEGAL_UPDATED_AT, LEGAL_CONTACT } from "./legal-content.ts";

const flat = (k: "privacidad" | "terminos" | "eliminacion") =>
  LEGAL_PAGES[k].sections.map((s: { title: string; body: string[] }) => `${s.title}\n${s.body.join("\n")}`).join("\n");

test("las tres páginas tienen título, fecha visible y aviso de revisión legal", () => {
  for (const k of ["privacidad", "terminos", "eliminacion"] as const) {
    assert.ok(LEGAL_PAGES[k].title.length > 3, k);
    assert.match(LEGAL_UPDATED_AT, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(LEGAL_PAGES[k].notice, /revis/i, k);
  }
});

test("la privacidad cubre Uso Limitado de Google, ARCO/LFPDPPP, revocación por red, menores y borrado automático", () => {
  const t = flat("privacidad");
  assert.match(t, /Google API Services User Data Policy, Limited Use/);
  assert.match(t, /no se usa para publicidad/i);
  assert.match(t, /derechos de Acceso, Rectificación, Cancelación y Oposición \(ARCO\)/);
  assert.match(t, /LFPDPPP|Ley Federal de Protección de Datos Personales/);
  for (const [red, paso] of [["Meta", "Quitar"], ["TikTok", "Apps y servicios"], ["LinkedIn", "Servicios que usan tus datos"], ["Google", "myaccount.google.com/permissions"]]) assert.match(t, new RegExp(`${red}: [^\\n]*${paso}|${red}[^\\n]*${paso}`), red);
  assert.match(t, /18 años/);
  assert.match(t, /se borran automáticamente: a las 24 horas[\s\S]*7 días/i);
  assert.match(t, /no vendemos/i);
});

test("los tres textos incluyen correo y WhatsApp de contacto", () => {
  assert.equal(LEGAL_CONTACT.email, "info@noxy.digital");
  assert.equal(LEGAL_CONTACT.whatsapp, "+52 998 172 5547");
  for (const k of ["privacidad", "terminos", "eliminacion"] as const) {
    const t = flat(k);
    assert.ok(t.includes("info@noxy.digital"), `${k} correo`);
    assert.ok(t.includes("+52 998 172 5547"), `${k} whatsapp`);
  }
});

test("la eliminación indica pasos y el plazo máximo de 30 días", () => {
  const t = flat("eliminacion");
  assert.match(t, /máximo de 30 días/);
  assert.match(t, /\/eliminacion-de-datos\?code=/);
  assert.match(t, /código/i);
});

test("términos: responsable Noxy Digital Studio en Cancún", () => {
  assert.match(flat("terminos"), /Noxy Digital Studio/);
  assert.match(flat("terminos"), /Cancún/);
});

import { readFileSync } from "node:fs";

test("el pie de la landing enlaza a las tres páginas y AppShell y permisos coinciden en las rutas públicas", () => {
  const landing = readFileSync(new URL("../../components/landing/LandingPage.tsx", import.meta.url), "utf8");
  const shell = readFileSync(new URL("../../components/AppShell.tsx", import.meta.url), "utf8");
  const perms = readFileSync(new URL("../permissions.ts", import.meta.url), "utf8");
  for (const p of ["/privacidad", "/terminos", "/eliminacion-de-datos"]) {
    assert.ok(landing.includes(`href="${p}"`), `pie: ${p}`);
    assert.ok(shell.includes(`"${p}"`), `AppShell: ${p}`);
    assert.ok(perms.includes(`"${p}"`), `permisos: ${p}`);
  }
});
