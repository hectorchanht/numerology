import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// conv-676 T36 seam:掣嘅外觀(底色 / 框 / 陰影)只可以喺 globals.css 嘅 .btn 系列;
// <button> 著嘅其他 class 只管尺寸同排位。整個掣自己上色嘅新 class 即 fail。
const root = new URL("../", import.meta.url);
const css = readFileSync(new URL("app/globals.css", root), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const tsx = ["app/", "components/", "lib/"].flatMap((d) =>
  readdirSync(new URL(d, root), { recursive: true }).filter((f) => f.endsWith(".tsx")).map((f) => d + f));

const FAMILY = /^(btn|icon-btn)$/;
// 有自己一套元件樣式:唔算「掣」
const COMPONENT = /card|tile|row|item|tab|chip|pill|switch|toggle|option|cell|thumb|swatch|link|track|slider/;
const PAINT = /(^|;)\s*(background(-color|-image)?|border(-(top|right|bottom|left|color))?|box-shadow)\s*:(?!\s*(none|0|transparent|inherit)\s*(;|$))/;

const worn = new Map();
for (const f of tsx)
  for (const [, a, b] of readFileSync(new URL(f, root), "utf8").matchAll(/<button\b[^>]*?className=(?:"([^"]*)"|\{`([^`]*)`\})/g))
    for (const c of (a ?? b).replace(/\$\{[^}]*\}/g, " ").split(/\s+/).filter(Boolean)) worn.set(c, f);

const painted = new Set();
for (const [, sel, body] of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
  if (!PAINT.test(body)) continue;
  for (const s of sel.split(",")) {
    const last = s.trim().split(/[\s>+~]+/).pop();
    if (!/:/.test(last)) { const cs = [...last.matchAll(/\.([\w-]+)/g)].map((m) => m[1]); if (cs.length && !cs.some((c) => FAMILY.test(c))) painted.add(cs[0]); }
  }
}

test("掣嘅外觀只有一個來源:.btn 系列", () => {
  assert.ok(worn.size > 10 && painted.size > 10, `掃描要搵到嘢: ${worn.size} / ${painted.size}`);
  const bespoke = [...worn].filter(([c]) => !FAMILY.test(c) && !COMPONENT.test(c) && painted.has(c)).map(([c, f]) => `${f} .${c}`);
  assert.deepEqual(bespoke, []);
});

test("每個用到嘅 .btn 變體喺 globals.css 有定義", () => {
  for (const v of ["choice", "soft", "mini", "cite"]) {
    assert.ok(worn.has(v), `.btn.${v} 冇掣用`);
    assert.ok(css.includes(`.btn.${v} {`), `.btn.${v} 未定義`);
  }
});
