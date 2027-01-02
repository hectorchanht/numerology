import { MINGLI_GLOSSARY } from "@numerology/knowledge/mingli-glossary";
import { YIJING_GLOSSARY, type GlossaryTerm } from "@numerology/knowledge/glossary";
import type { AiLocale } from "@numerology/ai";
import { baseDict, getPack, loadPack } from "./localePacks.js";
import { lockScriptSync, warmScript } from "@dawn-studio/zh-convert";

/**
 * 選詞解釋嘅事實來源:選中嘅字對得返本站術語表,就將嗰條釋義交俾模型照住講。
 * 免費模型自己答會錯(偏印試過答成「一對卦」);術語表係人手核對過嘅。
 */
const ALL = [...new Map([...MINGLI_GLOSSARY, ...YIJING_GLOSSARY].map((g) => [g.term, g])).values()];
const MAX_ENTRIES = 3;

/** 英文釋義開頭嘅名(「Indirect Resource — …」);冇名嘅條目唔配英文。 */
const enName = (g: GlossaryTerm): string => /^([A-Z][^—(;:]{2,40}?)(?: \([^)]*\))? — /.exec(g.en)?.[1]?.toLowerCase() ?? "";
/** 韓文助詞:選詞時好易揀多一個。 */
const KO_TAIL = /(?:으로|에서|은|는|이|가|을|를|의|과|와|도|로|에)$/u;

/** 揀中嘅字 → 術語表條目:成段就係嗰個詞排先,否則搵入面包含嘅詞(長詞優先,最多三條)。 */
export async function findEntries(text: string, locale: AiLocale): Promise<{ entries: GlossaryTerm[]; exact: boolean }> {
  await Promise.all([warmScript("zh-Hant"), loadPack(locale)]);
  const pack = getPack(locale);
  const hant = lockScriptSync(text, "zh-Hant").trim();
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const whole = text.trim().toLowerCase();
  const local = (g: GlossaryTerm) => pack?.terms[g.term] ?? pack?.names[g.term] ?? "";
  const exact = ALL.filter((g) => {
    const l = local(g);
    return g.term === hant || g.term === text || (l.length > 1 && l === whole) || (enName(g) !== "" && enName(g) === whole);
  });
  if (exact.length) return { entries: exact.slice(0, MAX_ENTRIES), exact: true };

  const hits: GlossaryTerm[] = [];
  let rest = hant;
  for (const g of [...ALL].sort((a, b) => b.term.length - a.term.length)) {
    if (hits.length === MAX_ENTRIES) break;
    const l = local(g);
    // 單字詞(合、刑…)多數係普通詞一部分,唔當命中
    const inHan = g.term.length > 1 && rest.includes(g.term);
    const inLocal = l.length > 1 && (locale === "ko" ? words.some((w) => w === l || w.replace(KO_TAIL, "") === l) : text.includes(l));
    const name = enName(g);
    const inEn = locale === "en" && name.includes(" ") && ` ${words.join(" ")} `.includes(` ${name} `);
    if (!inHan && !inLocal && !inEn) continue;
    rest = rest.split(g.term).join(" ");
    hits.push(g);
  }
  return { entries: hits, exact: false };
}

const entryText = (g: GlossaryTerm, locale: AiLocale): string => getPack(locale)?.glossary[g.term] ?? g[baseDict(locale)];

/** 一條釋義:term 係當前語言嘅叫法,text 係術語表原文。 */
export interface GlossaryFact {
  term: string;
  text: string;
}

/** 選中文字對應嘅釋義;exact = 成段就係嗰個術語,可以直接當答案,唔使問模型。 */
export async function glossaryLookup(text: string, locale: AiLocale): Promise<{ facts: GlossaryFact[]; exact: boolean }> {
  const { entries, exact } = await findEntries(text, locale);
  const term = (g: GlossaryTerm) => {
    const l = getPack(locale)?.terms[g.term] ?? g.term;
    return l === g.term ? l : `${l}(${g.term})`;
  };
  return { facts: entries.map((g) => ({ term: term(g), text: entryText(g, locale) })), exact };
}

const LEAD: Record<AiLocale, string> = {
  zht: "以下是本站術語表的釋義,已經核對。解釋必須以它為準:第一句用白話講出它的意思,之後只可補充與它一致的內容,不可改變或否定它,也不可說成別的東西。",
  zhs: "以下是本站术语表的释义,已经核对。解释必须以它为准:第一句用白话讲出它的意思,之后只可补充与它一致的内容,不可改变或否定它,也不可说成别的东西。",
  en: "This is the checked glossary entry from this site. Your explanation must follow it: say its meaning plainly in the first sentence, then add only what agrees with it. Do not change it, contradict it, or describe something else.",
  ja: "次は本サイトの用語集の説明で、確認済みです。必ずこの内容に従ってください。最初の一文でその意味をやさしく言い、続けて矛盾しない補足だけを書きます。内容を変えたり、別のものとして説明したりしないでください。",
  ko: "다음은 이 사이트 용어집의 풀이이며 이미 확인된 내용이에요. 반드시 이 내용을 따라 주세요. 첫 문장에서 그 뜻을 쉽게 말하고, 이어서 어긋나지 않는 보충만 써 주세요. 내용을 바꾸거나 다른 것으로 설명하지 마세요.",
};

/**
 * 免費模型用:釋義已經原文顯示喺答案上面,佢只需要答選中文字其餘嘅部分。
 * 實測(2027-01-02)叫佢重述釋義會改錯:傷官「日主所生」寫成「生日主」。
 */
const REST: Record<AiLocale, string> = {
  zht: "讀者已在答案上方看到以下術語表釋義原文。請直接回答選取文字的其餘部分:這種情況在生活上代表什麼;如果問的是怎麼辦,就給一兩個具體做法。用釋義裏的性格、事業、財運等含義作依據。生剋關係和陰陽異同已由釋義說明,答案只談生活上的表現。",
  zhs: "读者已在答案上方看到以下术语表释义原文。请直接回答选取文字的其余部分:这种情况在生活上代表什么;如果问的是怎么办,就给一两个具体做法。用释义里的性格、事业、财运等含义作依据。生克关系和阴阳异同已由释义说明,答案只谈生活上的表现。",
  en: "The reader already sees this glossary entry, word for word, above your answer. Answer the rest of the selected text: what the situation means in daily life, or, if it asks what to do, one or two concrete steps. Base it on the character, career and money meanings in the entry. The entry already covers which element produces or controls which, and polarity, so write only about how it shows in life.",
  ja: "読者には次の用語集の説明が、そのまま答えの上に表示されています。選んだ言葉の残りの部分に答えてください。その状態が暮らしの中でどう表れるかを書き、どうすればよいかを聞いている場合は具体的な方法を一つか二つ挙げます。説明にある性格・仕事・財の意味を根拠にします。生剋と陰陽は説明に書いてあるので、暮らしでの表れ方だけを書いてください。",
  ko: "독자는 다음 용어집 풀이를 답변 바로 위에서 그대로 보고 있어요. 고른 글의 나머지 부분에 답해 주세요. 그 상태가 생활에서 어떻게 나타나는지 쓰고, 어떻게 해야 하는지 묻는 글이면 구체적인 방법을 한두 가지 알려 주세요. 풀이에 있는 성격, 일, 재물의 뜻을 근거로 삼으세요. 생극과 음양은 풀이에 이미 있으니 생활에서 나타나는 모습만 써 주세요.",
};

/** 交俾模型嘅事實段;術語表冇 → 空字串,照舊由模型自己答。shown = 釋義會另外顯示俾讀者。 */
export function factsPrompt(facts: GlossaryFact[], locale: AiLocale, shown: boolean): string {
  if (!facts.length) return "";
  return `${(shown ? REST : LEAD)[locale]}\n${facts.map((f) => `- ${f.term}: ${f.text}`).join("\n")}`;
}
