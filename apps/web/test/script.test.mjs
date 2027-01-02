import { test } from "node:test";
import assert from "node:assert/strict";
import { warmScript } from "@dawn-studio/zh-convert";
import { execFileSync } from "node:child_process";
import { lockScript, lockTextStream, scriptLocker } from "../test-dist/script.js";

// —— 占(卜筮義)保護:tongwen s2t 會將「占」→「佔」,app 層用 PUA 擋住 ——
test("script:占(卜筮義)唔會被轉做佔", async () => {
  await warmScript("zh-Hant");
  assert.equal(lockScript("易經占例庫", "zht"), "易經占例庫");
  assert.equal(lockScript("占辭原文", "zht"), "占辭原文");
  assert.equal(lockScript("陳敬仲占", "zht"), "陳敬仲占");
  assert.equal(lockScript("占卜結果", "zht"), "占卜結果");
});

test("script:占有照轉佔有(正確繁體)", async () => {
  await warmScript("zh-Hant");
  assert.equal(lockScript("占有慾很強", "zht"), "佔有慾很強");
});

test("script:簡體目標唔受影響", async () => {
  await warmScript("zh-Hans");
  assert.equal(lockScript("易經占例庫", "zhs"), "易经占例库");
  assert.equal(lockScript("佔有慾", "zhs"), "占有欲");
});

test("script:scriptLocker(AI 輸出)同樣保護占", async () => {
  const lock = await scriptLocker("zht");
  assert.ok(lock);
  assert.equal(lock("占得觀之否,占斷如下"), "占得觀之否,占斷如下");
});

// —— 日文 AI 正文混入簡體字 ——
test("script:日文 AI 正文嘅簡體字轉日文字形,日文字同繁體引文不變", async () => {
  const lock = await scriptLocker("ja");
  assert.ok(lock, "ja 一定要有字形鎖");
  assert.equal(lock("命宫は财帛と関係し、伤官の气が强い。时机を待つ。"), "命宮は財帛と関係し、傷官の気が強い。時機を待つ。");
  assert.equal(lock("头发・复杂・农历・最后・五脏"), "頭髪・複雑・農暦・最後・五臓");
  const same = "国の学校で会い、子午の冲と皇后、机の里。青龍は元亨利貞、傷官・劫財。";
  assert.equal(lock(same), same);
  const once = lock("宫财伤阳阴运发");
  assert.equal(lock(once), once);
});

test("script:日文 AI 串流逐塊轉字,唔漏尾", async () => {
  let push;
  const inner = { on: (e, f) => e === "text" && (push = f), finalMessage: async () => "ok", abort() {} };
  const s = lockTextStream(inner, await scriptLocker("ja"));
  let out = "";
  s.on("text", (d) => (out += d));
  ["命", "宫です。头", "发と财"].forEach((d) => push(d));
  await s.finalMessage();
  assert.equal(out, "命宮です。頭髪と財");
});

test("script:日文字形表同生成器一致", () => {
  execFileSync(process.execPath, [new URL("../../../scripts/gen-ja-kanji.mjs", import.meta.url).pathname, "--check"]);
});
