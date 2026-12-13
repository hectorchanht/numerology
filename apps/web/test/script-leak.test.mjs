import { test } from "node:test";
import assert from "node:assert/strict";
import { findScriptLeaks, formatScriptLeaks } from "@dawn-studio/zh-convert";
import { STRINGS, HTML_LANG, LOCALE_SWITCH_ARIA } from "../test-dist/i18n.js";
import { YIJING_STRINGS } from "../test-dist/yijingStrings.js";
import { lockScript, warmScriptFor } from "../test-dist/script.js";

// 字形洩漏 lint(Dawn Playbook §E 顯示層規則 + conv-456):
// zht 界面唔可以出簡體專用字,zhs 界面唔可以出繁體專用字。
// 修法永遠係升級 @dawn-studio/zh-convert(corpus + test),唔准喺 app 自己加對照表。

const SCRIPT = { zht: "zh-Hant", zhs: "zh-Hans", en: "zh-Hant" };

async function leaksOf(dict, script) {
  const out = [];
  for (const [k, v] of Object.entries(dict)) {
    if (typeof v !== "string") continue;
    const leaks = await findScriptLeaks(v, script);
    if (leaks.length) out.push(formatScriptLeaks(leaks, k));
  }
  return out;
}

for (const loc of ["zht", "zhs", "en"]) {
  test(`字形 lint:i18n ${loc} 字典無洩漏(${SCRIPT[loc]})`, async () => {
    const found = await leaksOf(STRINGS[loc], SCRIPT[loc]);
    assert.deepEqual(found, [], found.join("\n"));
  });
}

for (const loc of ["zht", "zhs"]) {
  test(`字形 lint:易經 ${loc} 字典無洩漏`, async () => {
    const dict = Object.fromEntries(Object.entries(YIJING_STRINGS).map(([k, v]) => [k, v[loc]]));
    const found = await leaksOf(dict, SCRIPT[loc]);
    assert.deepEqual(found, [], found.join("\n"));
  });
}

test("字形 lint:反證——種一個簡體字落 zht 字典,lint 一定要捉到", async () => {
  const seeded = { ...STRINGS.zht, "form.submit": "排盘" };
  const found = await leaksOf(seeded, "zh-Hant");
  assert.equal(found.length, 1);
  assert.match(found[0], /form\.submit: line 1: 盘 → 盤/);
});

test("字形 lint:語言切換器 aria-label 跟界面字形", async () => {
  for (const loc of ["zht", "zhs"]) {
    assert.deepEqual(await findScriptLeaks(LOCALE_SWITCH_ARIA[loc], SCRIPT[loc]), [], loc);
  }
  assert.equal(HTML_LANG.zhs, "zh-Hans");
});

test("字形 lint:繁體正本(標題 / Dawn footer)經顯示層轉 zhs 後無洩漏", async () => {
  await warmScriptFor("zh-Hans");
  const chrome = "知命 · 八字紫微合參 · 文化與自我反思工具，非宿命預測 · a Dawn Studio product";
  assert.ok((await findScriptLeaks(chrome, "zh-Hans")).length > 0, "原文應該係繁體");
  assert.deepEqual(await findScriptLeaks(lockScript(chrome, "zhs", "zh-Hant"), "zh-Hans"), []);
  assert.equal(lockScript(chrome, "zht", "zh-Hant"), chrome);
});

test("字形 lint:學院 zhs 實測漏網(牀)——經 zh-convert 0.8.1 residual t2s 修正", async () => {
  await warmScriptFor("zh-Hans");
  const s = lockScript("皇帝的牀只有一米多寬", "zhs", "zh-Hant");
  assert.equal(s, "皇帝的床只有一米多宽");
  assert.deepEqual(await findScriptLeaks(s, "zh-Hans"), []);
});
