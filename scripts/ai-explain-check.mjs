#!/usr/bin/env node
// 真叫 /api/explain,睇答案有冇照住本站術語表講。用法同判讀見 docs/live-ai-language-check.md。
import { readFileSync } from "node:fs";
const base = process.argv[2] ?? "https://numerology.dawnstudio.app";
const simplified = new RegExp(`[${/FROM = "([^"]+)"/.exec(readFileSync(new URL("../apps/web/lib/jaKanji.data.ts", import.meta.url), "utf8"))[1]}]`, "u");
// [語言, 選中嘅字, 答案一定要有嘅事實]
const CASES = [
  ["zht", "偏印", /生日主而陰陽相同/],
  ["zhs", "偏印", /生日主而阴阳相同/],
  ["en", "偏印", /nourishes Day Master with same polarity/],
  ["en", "Indirect Resource", /nourishes Day Master with same polarity/],
  ["ja", "偏印", /日主を生じ、陰陽が同じ/],
  ["ja", "傷官", /日主が生じ、陰陽が異なる/],
  ["ko", "편인", /일간을 생하면서 음양이 같은/],
  ["ko", "식신", /일간이 생하면서 음양이 같은/],
  // 句子:由模型寫,只睇得出有冇提返術語表嘅重點,要自己讀
  ["zht", "偏印太旺怎麼辦", /想.{0,12}做|行動|學問|專長/],
  ["ja", "傷官が強い人", /創造|組織|ルール|反骨/],
  ["ko", "화기가 들어온 해", /막|집착|빚/],
];
const rows = await Promise.all(CASES.map(async ([locale, text, fact]) => {
  try {
    const res = await fetch(`${base}/api/explain`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ text, locale, fresh: true }),
      signal: AbortSignal.timeout(50_000),
    });
    const { answer = "", error } = await res.json();
    return { ok: res.ok && fact.test(answer) && !(locale === "ja" && simplified.test(answer)), name: `${locale} ${text}`, note: error ?? answer };
  } catch (err) {
    return { ok: false, name: `${locale} ${text}`, note: String(err) };
  }
}));
for (const r of rows) console.log(r.ok ? "PASS" : "FAIL", r.name, "|", r.note.replace(/\s+/g, " "));
process.exit(rows.every((r) => r.ok) ? 0 : 1);
