/// <reference lib="es2022.intl" />
/**
 * 選中嘅句子入面有術語時,釋義原文會同答案一齊顯示,模型只需要講生活上點表現。
 * 免費模型一掂命理結構就好易錯(實測 2027-01-02:傷官寫成「日主を生む」、偏印寫成陰陽相異、「甲木日生辛金就是伤官」),
 * 所以講日主、十神、五行、干支、陰陽嘅句子一律刪走,呢啲只由釋義講。
 * 寧可多刪:漏刪會顯示錯嘢,多刪只係少一句補充。
 */
const STRUCTURE = new RegExp(
  [
    "日主|日干|日元|日柱|命主|十神|通[変變]星|五行|天干|地支|干支|生肖|[陰阴][陽阳]|[生剋克尅]我|我[生剋克尅]",
    "[甲乙丙丁戊己庚辛壬癸][木火土金水]|[木火土金水][生剋克尅][木火土金水]",
    "day[ -]?master|day pillar|ten gods|heavenly stem|earthly branch|five elements|same element|\\b(?:yin|yang)\\b|polarit",
    "일간|일주|십성|십신|오행|천간|지지(?!하|를 받|받)|음양",
  ].join("|"),
  "iu",
);

/** 呢句有冇講命理結構(邊個生邊個、陰陽異同、五行干支)。 */
export const statesStructure = (sentence: string): boolean => STRUCTURE.test(sentence);

/** 刪走講命理結構嘅句子,其餘原樣保留;可能一句都唔剩。 */
export function dropStructure(answer: string, locale: string): string {
  const sentences = new Intl.Segmenter(locale === "zht" || locale === "zhs" ? "zh" : locale, { granularity: "sentence" }).segment(answer);
  const kept = Array.from(sentences, (s) => s.segment)
    .filter((s) => !statesStructure(s))
    .join("")
    .trim();
  return /[\p{L}\p{N}]/u.test(kept) ? kept : "";
}
