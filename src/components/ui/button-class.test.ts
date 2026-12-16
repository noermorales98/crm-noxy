import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { buttonClass } from "./button-class.ts";

const classes = (s: string) => new Set(s.split(/\s+/).filter(Boolean));

test("primary button: theme action colours, 10px radius, 44px mobile / 40px desktop, press feedback", () => {
  const c = classes(buttonClass());
  for (const k of ["bg-action-primary", "text-action-primary-foreground", "hover:bg-action-secondary", "rounded-control", "min-h-11", "lg:min-h-10", "crm-press", "disabled:opacity-50", "text-sm"]) {
    assert.ok(c.has(k), `missing ${k}`);
  }
  assert.ok(![...c].some((k) => /#[0-9a-f]{3,6}|hover:bg-black|hover:opacity|rounded-lg|outline-none/i.test(k)), "no hand-written colours, other radii or a removed focus ring");
});

test("secondary button is Lavanda with Obsidiana; small size keeps the 12px floor and the touch target", () => {
  const s = classes(buttonClass({ variant: "secondary", size: "sm" }));
  assert.ok(s.has("bg-surface-sidebar") && s.has("text-text-primary"));
  assert.ok(s.has("text-xs") && s.has("min-h-11"));
  assert.ok(!s.has("bg-action-primary"));
});

test("className only adds placement", () => {
  assert.match(buttonClass({ className: "w-full" }), /\bw-full$/);
});

test("Button defaults to type=button, announces loading and is exported from the ui barrel", () => {
  const src = readFileSync(new URL("./Button.tsx", import.meta.url), "utf8");
  assert.match(src, /type = "button"/);
  assert.match(src, /aria-busy=\{loading \|\| undefined\}/);
  assert.match(src, /disabled=\{disabled \|\| loading\}/);
  assert.match(src, /motion-safe:animate-spin/);
  const barrel = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
  assert.match(barrel, /export \{ Button \} from "\.\/Button"/);
  const crmUi = readFileSync(new URL("../../lib/crm-ui.ts", import.meta.url), "utf8");
  assert.match(crmUi, /btnPrimary = buttonClass\(\{ variant: "primary" \}\)/, "btnPrimary comes from the same source");
});
