import { FROM, TO } from "./jaKanji.data.js";

/**
 * 日文 AI 正文混入簡體字(宫、财…)→ 日文字形。只郁日文冇嘅字,所以日文本身嘅字(国、学、冲)同繁體引文不變。
 * 冪等;表由 scripts/gen-ja-kanji.mjs 生成。
 */
const chars = new Map<string, string>();
const to = [...TO];
[...FROM].forEach((c, i) => chars.set(c, to[i]!));

/** 一簡對多正、或者用咗日文另有意思嘅字(后、机、据、征):要睇詞先轉得啱。 */
const PHRASES: Record<string, string> = {
  头发: "頭髪", 复杂: "複雑", 重复: "重複", 复数: "複数", 复合: "複合",
  农历: "農暦", 旧历: "旧暦", 新历: "新暦", 阳历: "陽暦", 阴历: "陰暦", 公历: "公暦", 历法: "暦法", 日历: "日暦",
  时机: "時機", 机会: "機会", 机能: "機能", 天机: "天機", 危机: "危機",
  最后: "最後", 以后: "以後", 今后: "今後", 前后: "前後", 之后: "之後", 后天: "後天", 后半: "後半",
  根据: "根拠", 依据: "依拠", 证据: "証拠", 特征: "特徴", 象征: "象徴",
};
const RE = new RegExp(`${Object.keys(PHRASES).join("|")}|[${FROM}]`, "gu");

export function fixJaKanji(s: string): string {
  return s.replace(RE, (m) => PHRASES[m] ?? chars.get(m) ?? m);
}
