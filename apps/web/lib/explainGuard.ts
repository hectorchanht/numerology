/// <reference lib="es2022.intl" />
/**
 * 選中嘅句子入面有術語時,釋義原文會同答案一齊顯示,模型只需要講生活上點表現。
 * 免費模型一掂命理結構就好易錯(實測 2027-01-02:傷官寫成「日主を生む」、偏印寫成陰陽相異、「甲木日生辛金就是伤官」),
 * 所以講日主、十神、五行、干支、陰陽嘅句子一律刪走,呢啲只由釋義講。
 * 寧可多刪:漏刪會顯示錯嘢,多刪只係少一句補充。
 */
const STRUCTURE = new RegExp(
  [
    "日主|日干|日元|日柱|命主|十神|通[変變]星|五行|天干|地支|干支|生肖|神[煞殺杀]|[身命][宮宫]|主星|[陰阴][陽阳]|[生剋克尅]我|我[生剋克尅]",
    "[甲乙丙丁戊己庚辛壬癸][木火土金水]|[木火土金水][生剋克尅][木火土金水]",
    "day[ -]?master|day pillar|ten gods|heavenly stem|earthly branch|five elements|same element|\\b(?:yin|yang)\\b|polarit",
    "일간|일주|십성|십신|오행|천간|지지(?!하|를 받|받)|음양|신살|명궁|신궁|주성(?!분)",
  ].join("|"),
  "iu",
);

/** 呢句有冇講命理結構(邊個生邊個、陰陽異同、五行干支)。 */
export const statesStructure = (sentence: string): boolean => STRUCTURE.test(sentence);

/** 由術語本身開頭再落一次定義嘅句子(「偏印」指的是…);「偏印太旺」嗰類唔算。 */
function redefines(terms: string[]): (sentence: string) => boolean {
  const names = terms.flatMap((t) => t.split(/[()]/)).filter(Boolean).map((t) => t.replace(/[.*+?^${}|[\]\\]/g, "\\$&"));
  if (!names.length) return () => false;
  const q = "[\\s「『“”\"'’‘*」』]*";
  const verb = "(?:就?是|就?指|代表|意思|又[稱称]|とは|は|という|은|는|이란|란|(?:is|are|refers|means|represents)\\b)";
  const re = new RegExp(`^${q}(?:the )?(?:${names.join("|")})${q}${verb}`, "iu");
  return (s) => re.test(s);
}

/** 刪走講命理結構、或者重新定義術語嘅句子,其餘原樣保留;可能一句都唔剩。 */
export function dropStructure(answer: string, locale: string, terms: string[] = []): string {
  const defines = redefines(terms);
  const sentences = new Intl.Segmenter(locale === "zht" || locale === "zhs" ? "zh" : locale, { granularity: "sentence" }).segment(answer);
  const kept = Array.from(sentences, (s) => s.segment)
    .filter((s) => !statesStructure(s) && !defines(s))
    .join("")
    .trim();
  return /[\p{L}\p{N}]/u.test(kept) ? kept : "";
}
