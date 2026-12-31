/**
 * 課文「先圖後字」的文字預算(Hector 2026-10-31:畫面太多字會令人無所適從)。
 * 每節只露一段導語,其餘收入「詳解」,一字不刪。
 *
 * 120 字點解:360px 手機一行約 18 字,120 字 ≈ 7 行 ≈ 210px,不足一屏三分一;
 * 連標題與「詳解」掣,一屏最多見到兩至三節導語,而非一整屏字。
 */
export const SECTION_LEAD_MAX = 120;
/** 開場圖解全部字數上限(標記 + 名稱 + 口訣)。 */
export const VISUAL_TEXT_MAX = 180;

const OPEN = "「『（(《【";
const CLOSE = "」』）)》】";

/** 按句切開;引號、括號內不切,免得拆散古籍引文。 */
export function splitSentences(text: string, enders = "。！？"): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    cur += ch;
    if (OPEN.includes(ch)) depth++;
    else if (CLOSE.includes(ch)) depth = Math.max(0, depth - 1);
    const ended = enders.includes(ch) || (CLOSE.includes(ch) && enders.includes(text[i - 1] ?? ""));
    if (depth === 0 && ended && !CLOSE.includes(text[i + 1] ?? "")) {
      out.push(cur);
      cur = "";
    }
  }
  if (cur) out.push(cur);
  return out;
}

function takeUpTo(parts: string[], max: number): string {
  let lead = "";
  for (const p of parts) {
    if ((lead + p).length > max) break;
    lead += p;
  }
  return lead;
}

/** 一節課文 → 導語 + 收起的其餘段落。lead + rest 拼回即原文。 */
export function splitLead(body: string[], max = SECTION_LEAD_MAX): { lead: string; rest: string[] } {
  const [first = "", ...others] = body;
  // 首句已超預算:退而按分句切
  const lead = takeUpTo(splitSentences(first), max) || takeUpTo(splitSentences(first, "；：，;:,"), max) || first;
  const tail = first.slice(lead.length);
  return { lead, rest: tail ? [tail, ...others] : others };
}
