#!/usr/bin/env node
// 真叫 /api/explain,睇答案有冇照住本站術語表講。用法同判讀見 docs/live-ai-language-check.md。
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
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
];
/**
 * 講反咗嘅關係,逐個詞、逐種語言寫死(唔用網站嗰個過濾規則,免得兩邊一齊漏)。
 * 偏印:生日主,陰陽相同。傷官:日主所生,陰陽相異。
 */
const REVERSED = {
  偏印: {
    zht: /日主(?:所|會|去|能)?[生剋](?!活)|[剋克洩](?:制|住)?日主|[陰陽性極][^。]{0,8}(?:相異|相反|不同)|神煞/,
    en: /day master(?: itself)?\s+(?:\w+\s+)?(?:produc|nourish|generat|creat|control)|(?:produced|nourished|generated|created) by (?:the |your )?day master|controls (?:the |your )?day master|(?:opposite|different) (?:yin|polarit)/i,
    ko: /일간이[^.]{0,8}[생극]하|일간을[^.]{0,6}극|음양이[^.]{0,6}(?:다르|다른|반대)/,
  },
  傷官: {
    zhs: /(?<!被)生(?:助|扶|出)?日主|[克剋](?:制)?日主|阴阳[^。]{0,4}相同|同性/,
    ja: /日主[^。]{0,12}を(?:生|剋|産|助)|日主[^。]{0,8}の(?:母|親)|陰陽[^。]{0,4}同じ/,
  },
};
export const isReversed = (term, locale, text) => REVERSED[term][locale].test(text);

// [語言, 選中嘅字, 術語, 釋義原文一定要有] 句子:釋義要原文喺 facts,模型嗰段唔可以講反
const PHRASES = [
  ["zht", "偏印太旺怎麼辦", "偏印", /生日主而陰陽相同/],
  ["zhs", "伤官很旺的人", "傷官", /日主所生而阴阳相异/],
  ["en", "too much Indirect Resource", "偏印", /nourishes Day Master with same polarity/],
  ["ja", "傷官が強い人", "傷官", /日主が生じ、陰陽が異なる/],
  ["ko", "편인이 강하면", "偏印", /일간을 생하면서 음양이 같은/],
];
const ROUNDS = 3; // 模型每次答案唔同,問多幾次

async function ask(base, locale, text, judge) {
  const name = `${locale} ${text}`;
  try {
    const res = await fetch(`${base}/api/explain`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ text, locale, fresh: true }),
      signal: AbortSignal.timeout(50_000),
    });
    const d = await res.json();
    const answer = d.answer ?? "";
    const why = !res.ok ? "http" : locale === "ja" && simplified.test(answer) ? "simplified character" : judge(d, answer);
    return { ok: !why, name, note: `${why ? `[${why}] ` : ""}${d.source ?? "model"}: ${d.error ?? answer}` };
  } catch (err) {
    return { ok: false, name, note: String(err) };
  }
}

/** 一句嘅判決:空字串 = 過。 */
export function judgePhrase(d, term, locale, fact) {
  const entry = d.source === "glossary" ? d.answer : (d.facts ?? []).map((f) => f.text).join("\n");
  if (!fact.test(entry)) return "glossary entry not shown";
  return d.source !== "glossary" && isReversed(term, locale, d.answer) ? "relation reversed" : "";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2] ?? "https://numerology.dawnstudio.app";
  const rows = await Promise.all([
    ...CASES.map(([locale, text, fact]) => ask(base, locale, text, (_, a) => (fact.test(a) ? "" : "fact missing"))),
    ...PHRASES.flatMap(([locale, text, term, fact], i) =>
      Array.from({ length: ROUNDS }, async (_, round) => {
        // 逐個錯開:預算計數係同一個 KV 鍵,Cloudflare 每秒只准寫一次
        await sleep((round * PHRASES.length + i) * 1500);
        return ask(base, locale, text, (d) => judgePhrase(d, term, locale, fact));
      })),
  ]);
  for (const r of rows) console.log(r.ok ? "PASS" : "FAIL", r.name, "|", r.note.replace(/\s+/g, " "));
  process.exit(rows.every((r) => r.ok) ? 0 : 1);
}
