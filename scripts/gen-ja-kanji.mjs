#!/usr/bin/env node
// 生成 apps/web/lib/jaKanji.data.ts:「只有簡體先有」嘅字 → 日文字形。
// 日文有冇呢個字,以 JIS X 0208 為準(Shift_JIS 解得出 = 日文字,唔鬱)。用法:node scripts/gen-ja-kanji.mjs [--check]
import { readFileSync, writeFileSync } from "node:fs";
import { Converter } from "opencc-js";

const jis = new Set();
const sjis = new TextDecoder("shift_jis");
for (let hi = 0x88; hi <= 0xea; hi++) {
  if (hi >= 0xa0 && hi < 0xe0) continue;
  for (let lo = 0x40; lo <= 0xfc; lo++) {
    const c = sjis.decode(Uint8Array.of(hi, lo));
    if (/^[\u4e00-\u9fff]$/u.test(c)) jis.add(c);
  }
}
/** JIS 有收,但日文實際唔會咁寫;另加幾個逐字轉會揀錯嘅字。有日文用法嘅(冲、后、机、里、干、叶…)唔入。 */
const EXTRA = Object.fromEntries("个個 从従 儿児 听聴 坏壊 梦夢 弃棄 无無 气気 愿願 网網 迹跡 决決 荐薦 夸誇 隶隷 广広 厂廠 脏臓 钟鐘 龙龍".split(" ").map((p) => [...p]));
const s2t = Converter({ from: "cn", to: "t" });
const t2jp = Converter({ from: "t", to: "jp" });
let from = "";
let to = "";
for (let cp = 0x4e00; cp <= 0x9fff; cp++) {
  const c = String.fromCodePoint(cp);
  if (jis.has(c) && !EXTRA[c]) continue;
  const trad = s2t(c);
  const ja = EXTRA[c] ?? t2jp(trad);
  if (ja === c || (trad === c && !EXTRA[c]) || !jis.has(ja)) continue;
  from += c;
  to += ja;
}
const out = `// AUTO-GENERATED:node scripts/gen-ja-kanji.mjs(資料:opencc-js,MIT)。唔好手改。
/** 只有簡體先有嘅字(JIS X 0208 冇),同 TO 逐字對應。 */
export const FROM = "${from}";
export const TO = "${to}";
`;
const file = new URL("../apps/web/lib/jaKanji.data.ts", import.meta.url);
if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== out) { console.error("jaKanji.data.ts 過期:重跑 node scripts/gen-ja-kanji.mjs"); process.exit(1); }
} else writeFileSync(file, out);
console.log(`${jis.size} JIS kanji, ${[...from].length} pairs`);
