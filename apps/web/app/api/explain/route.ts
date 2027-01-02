import { chatComplete, toAiLocale } from "@numerology/ai";
import { ensureEnv } from "@/lib/env";
import { errorResponse } from "@/lib/http";
import { sha256hex } from "@/lib/hash";
import { AI_CACHE_TTL_SECONDS, sharedCacheKv } from "@/lib/aiCache";
import { scriptLocker } from "@/lib/script";
import { explainAi, explainAnswer, explainCacheSeed, explainMaxTokens, usesSiteModel } from "@/lib/explain";
import { factsPrompt, glossaryLookup } from "@/lib/explainGlossary";
import { dropStructure, statesStructure } from "@/lib/explainGuard";

export const runtime = "edge";
export const dynamic = "force-dynamic";

/** prompt 版本:改 prompt 即換緩存鍵,不串味。v3 = 釋義另外顯示,免費模型只答其餘部分。 */
const PROMPT_VERSION = "explain/v3";
const MAX_TEXT_LEN = 40;

const SYS: Record<string, string> = {
  zht: `你是命理/易經小助手。用戶在閱讀時選取了一個詞語,請用白話解釋它在命理或易經語境下的意思。要求:第一句先用白話講結論(這個詞是什麼意思),再補一兩句依據;兩三句、150字以內,說人話,術語第一次出現就當場用白話註解,唔好展開成大篇報告,唔好預測具體事件。`,
  zhs: `你是命理/易经小助手。用户在阅读时选取了一个词语,请用白话解释它在命理或易经语境下的意思。要求:第一句先用白话讲结论(这个词是什么意思),再补一两句依据;两三句、150字以内,说人话,术语第一次出现就当场用白话注解,不要展开成大篇报告,不要预测具体事件。`,
  en: `You are a Chinese metaphysics / Yijing assistant. The user highlighted a term while reading. Explain what it means in a Chinese-metaphysics or Yijing context, in plain language: first sentence gives the plain-language conclusion (what the term means), then one or two sentences of basis; two or three sentences total, under 120 words, no long report, no predictions of specific events.`,
  ja: `あなたは命理・易経の案内役です。利用者が読んでいる途中で選んだ言葉について、命理または易経での意味をやさしい日本語(です・ます調、新字体)で説明してください。最初の一文でその言葉の意味を言い切り、続けて根拠を一、二文添えます。全体で二、三文、150字以内。専門用語は初出でかみ砕きます。具体的な出来事の予言はせず、言葉の説明だけを書いてください。`,
  ko: `당신은 명리·주역 길잡이예요. 사용자가 읽다가 고른 낱말이 명리나 주역에서 어떤 뜻인지 쉬운 한국어(해요체)로 설명해 주세요. 첫 문장에서 그 낱말의 뜻을 분명히 말하고, 이어서 근거를 한두 문장 덧붙여 주세요. 전체 두세 문장, 150자 이내. 전문 용어는 처음 나올 때 바로 풀어 써 주세요. 구체적인 사건을 예언하지 말고 낱말 설명만 써 주세요.`,
};

/**
 * POST /api/explain — 選詞 AI 解釋(短答案,非流式)。
 * 用戶可選 provider(請求體 `ai`,見 aiRequestParts());冇帶就默認 Workers AI,
 * 與報告路由共用同一個 $2/月 KV 預算守衛
 * (超支 → 乾淨 JSON 429,不燒錢);命中 KV 緩存則零消耗。
 * 選中嘅成段係術語 → 免費模型唔使出場,直接用術語表釋義(source: "glossary")。
 * 句中有術語 → 免費模型只答其餘部分;釋義原文喺 facts 一齊返,講日主、五行、陰陽等結構嘅句子刪走
 * (一句都唔剩就淨係返釋義)。用戶自選嘅 provider 照舊自己答,釋義入 prompt。
 * 選取文字限 2–40 字,防止濫用。
 */
export async function POST(req: Request): Promise<Response> {
  try {
    await ensureEnv();
    const body = (await req.json()) as { text?: unknown; locale?: unknown; fresh?: unknown; ai?: unknown };
    const text = typeof body.text === "string" ? body.text.trim() : "";
    const locale = toAiLocale(body.locale);
    if (!text || text.length < 2) throw new Error("請選取至少兩個字");
    if (text.length > MAX_TEXT_LEN) throw new Error("選取文字過長,請縮短至 40 字內");

    const { facts, exact } = await glossaryLookup(text, locale);
    const shown = usesSiteModel(body) && facts.length > 0;
    const fromGlossary = () => Response.json({ answer: facts.map((f) => f.text).join("\n\n"), source: "glossary" });
    if (shown && exact) return fromGlossary();
    const guarded = shown && facts.some((f) => statesStructure(f.text));
    /** 緩存存模型原文,出口先刪句:規則改咗,舊緩存即刻跟。 */
    const respond = (raw: string, cached?: true) => {
      const answer = guarded ? dropStructure(raw, locale, facts.map((f) => f.term)) : raw;
      if (shown && !answer) return fromGlossary();
      return Response.json({ answer, ...(shown ? { facts } : {}), ...(cached ? { cached } : {}) });
    };

    // 字形鎖:寫緩存前轉;命中亦再鎖一次(冪等,修正舊緩存)。純 CPU,零 AI 調用。
    const lock = (await scriptLocker(locale)) ?? ((s: string) => s);
    const ai = explainAi(body);
    const kv = sharedCacheKv(ai);
    const cacheKey = `explain:1:${await sha256hex(explainCacheSeed(PROMPT_VERSION, locale, text, body))}`;
    // fresh = 用戶撳「重新生成」:唔讀舊答案,新答案照寫入覆蓋。
    if (kv && body.fresh !== true) {
      try {
        const hit = await kv.get(cacheKey);
        if (hit) return respond(lock(hit), true);
      } catch {
        /* 讀失敗按 miss 處理 */
      }
    }

    const given = factsPrompt(facts, locale, shown);
    const { text: answer } = await chatComplete(
      {
        kind: "chat",
        maxTokens: explainMaxTokens(ai),
        system: [{ text: SYS[locale] ?? SYS.zht }],
        messages: [{ role: "user", content: `解釋「${text}」是什麼意思。${given ? `\n\n${given}` : ""}` }],
      },
      ai,
    );
    const out = lock(explainAnswer(answer));
    if (kv && out) {
      try {
        await kv.put(cacheKey, out, { expirationTtl: AI_CACHE_TTL_SECONDS });
      } catch {
        /* 寫入失敗不影響已返回的響應 */
      }
    }
    return respond(out);
  } catch (err) {
    return errorResponse(err, { fallback: "AI 解釋失敗", stage: "ai" });
  }
}
