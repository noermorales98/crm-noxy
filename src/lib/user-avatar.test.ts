import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { USER_AVATARS, isUserAvatarId, parseUserAvatar, userAvatarById } from "./user-avatar.ts";

test("hay 12 avatares con ids únicos y colores válidos", () => {
  assert.equal(USER_AVATARS.length, 12);
  assert.equal(new Set(USER_AVATARS.map((a: { id: string }) => a.id)).size, 12);
  for (const a of USER_AVATARS as readonly { fondo: string; piel: string; pelo: string; ropa: string }[]) {
    for (const color of [a.fondo, a.piel, a.pelo, a.ropa]) assert.match(color, /^#[0-9a-fA-F]{6}$/);
  }
});

test("cada avatar se distingue de los demás por su combinación", () => {
  const llaves = (USER_AVATARS as readonly Record<string, unknown>[]).map((a) => JSON.stringify({ ...a, id: undefined }));
  assert.equal(new Set(llaves).size, USER_AVATARS.length);
});

test("solo acepta ids que existen", () => {
  assert.equal(isUserAvatarId("ana"), true);
  assert.equal(isUserAvatarId("nadie"), false);
  assert.equal(isUserAvatarId(undefined), false);
  assert.equal(isUserAvatarId(3), false);
});

test("parseUserAvatar: id válido, null para quitarlo y rechazo del resto", () => {
  assert.deepEqual(parseUserAvatar("jade"), { ok: true, avatar: "jade" });
  assert.deepEqual(parseUserAvatar(null), { ok: true, avatar: null });
  assert.deepEqual(parseUserAvatar("<script>"), { ok: false });
  assert.deepEqual(parseUserAvatar(undefined), { ok: false });
  assert.deepEqual(parseUserAvatar({ id: "ana" }), { ok: false });
});

test("userAvatarById devuelve null si no hay o no existe", () => {
  assert.equal(userAvatarById(null), null);
  assert.equal(userAvatarById("x"), null);
  assert.equal(userAvatarById("luz")?.id, "luz");
});
