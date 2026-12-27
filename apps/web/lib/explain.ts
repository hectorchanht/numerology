import type { ProviderOptions } from "@numerology/ai";
import { parseAi, resolveServerAi } from "./aiOpts.js";
import { isMacProvider } from "./providerMeta.js";
import { splitThinking } from "./thinking.js";

/**
 * 選詞 AI 解釋:用邊個 provider 由用戶決定(同報告/解卦共用 AI 設定),
 * 冇帶 `ai` 先行預設 Workers AI —— 預設可以,強制唔得。
 * 自定義人設唔適用於呢個短答案,所以只取 `ai` 部分。
 */
export function explainAi(body: unknown): ProviderOptions | undefined {
  const ai = resolveServerAi({ ai: (body as { ai?: unknown } | null)?.ai });
  // 本地推理模型被壓制思考時會將規劃寫入正文 → 照報告路由做法:捕捉思考,之後由 explainAnswer 抽走。
  return ai?.provider && isMacProvider(ai.provider) ? { ...ai, captureThinking: true } : ai;
}

/** 輸出上限:捕捉思考時同一 budget 要裝思考 + 答案(qwen3:30b 思考可過千 token)。 */
export function explainMaxTokens(ai: ProviderOptions | undefined): number {
  return ai?.captureThinking ? 3000 : 400;
}

/** 抽走思考,只留答案;諗到撞頂都未開始答 → 報錯(唔會當答案顯示或入緩存)。 */
export function explainAnswer(text: string): string {
  const { content, thinking } = splitThinking(text);
  if (!content.trim() && thinking) throw new Error("模型未能在字數上限內完成解釋,請重試或改用其他模型");
  return content.trim();
}

/**
 * 緩存鍵原文(未哈希)。冇自選 → 沿用舊格式,原有緩存照用;
 * 有自選 → 加入 provider/model/baseURL,唔同模型嘅答案唔會串味。apiKey 絕不入鍵。
 */
export function explainCacheSeed(promptVersion: string, locale: string, text: string, body: unknown): string {
  const base = `${promptVersion}|${locale}|${text}`;
  const ai = parseAi({ ai: (body as { ai?: unknown } | null)?.ai });
  const provider = (ai?.provider ?? "workers-ai").toLowerCase();
  if (provider === "workers-ai" && !ai?.model) return base;
  return `${base}|2|${JSON.stringify([provider, ai?.model ?? "", ai?.baseURL ?? ""])}`;
}
