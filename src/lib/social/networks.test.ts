import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { DECLARED_NETWORKS, ENABLED_NETWORKS, isEnabled, networkLabel, networkVisual, profileHref, reconnectHref } from "./networks.ts";

test("solo Facebook e Instagram están encendidas; TikTok y YouTube declaradas y apagadas", () => {
  assert.deepEqual([...ENABLED_NETWORKS], ["FACEBOOK", "INSTAGRAM"]);
  assert.deepEqual([...DECLARED_NETWORKS], ["FACEBOOK", "INSTAGRAM", "TIKTOK", "YOUTUBE"]);
  for (const n of ENABLED_NETWORKS) assert.ok((DECLARED_NETWORKS as readonly string[]).includes(n));
  assert.equal(isEnabled("TIKTOK"), false);
  assert.equal(isEnabled("YOUTUBE"), false);
});

test("isEnabled: coincidencia exacta, sin normalizar", () => {
  assert.equal(isEnabled("FACEBOOK"), true);
  assert.equal(isEnabled("INSTAGRAM"), true);
  for (const bad of ["", "facebook", "Instagram", " FACEBOOK", "FACEBOOK ", "LINKEDIN", null, undefined, 0, {}]) assert.equal(isEnabled(bad), false, String(bad));
});

test("networkLabel: Meta como siempre; el resto «Red no disponible»", () => {
  assert.equal(networkLabel("FACEBOOK"), "Facebook");
  assert.equal(networkLabel("INSTAGRAM"), "Instagram");
  for (const n of ["TIKTOK", "YOUTUBE", "", "facebook", "XYZ"]) assert.equal(networkLabel(n), "Red no disponible");
});

test("networkVisual: tono de Meta; neutro para el resto (nunca el de Facebook)", () => {
  assert.deepEqual(networkVisual("FACEBOOK"), { tone: "facebook" });
  assert.deepEqual(networkVisual("INSTAGRAM"), { tone: "instagram" });
  for (const n of ["TIKTOK", "YOUTUBE", "", "facebook", "XYZ"]) assert.deepEqual(networkVisual(n), { tone: "neutral" });
});

test("reconnectHref: solo Meta tiene flujo de reconexión", () => {
  assert.equal(reconnectHref("FACEBOOK", "c 1"), "/api/social/connect/meta?clientId=c%201");
  assert.equal(reconnectHref("INSTAGRAM", "c1"), "/api/social/connect/meta?clientId=c1");
  for (const n of ["TIKTOK", "YOUTUBE", "", "XYZ"]) assert.equal(reconnectHref(n, "c1"), null);
});

test("profileHref: igual que antes para Meta; null para el resto", () => {
  assert.equal(profileHref("INSTAGRAM", "@marca"), "https://www.instagram.com/marca/");
  assert.equal(profileHref("INSTAGRAM", "marca"), "https://www.instagram.com/marca/");
  assert.equal(profileHref("FACEBOOK", "Mi página"), "https://www.facebook.com/");
  for (const n of ["TIKTOK", "YOUTUBE", "", "XYZ"]) assert.equal(profileHref(n, "x"), null);
});
