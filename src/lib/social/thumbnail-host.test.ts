import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { isAllowedThumbnail } from "./thumbnail-host.ts";

test("solo miniaturas HTTPS de los servidores de Meta", () => {
  assert.equal(isAllowedThumbnail("https://scontent-qro1-1.cdninstagram.com/v/t51/abc.jpg?x=1"), true);
  assert.equal(isAllowedThumbnail("https://scontent.xx.fbcdn.net/v/abc.jpg"), true);
  assert.equal(isAllowedThumbnail("http://scontent.xx.fbcdn.net/v/abc.jpg"), false);
  assert.equal(isAllowedThumbnail("https://fbcdn.net.evil.com/a.jpg"), false);
  assert.equal(isAllowedThumbnail("https://169.254.169.254/latest"), false);
  assert.equal(isAllowedThumbnail(null), false);
  assert.equal(isAllowedThumbnail("no es url"), false);
});
