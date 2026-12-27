import type { ProviderOptions } from "@numerology/ai";
import { parseAi, resolveServerAi } from "./aiOpts.js";

/**
 * 選詞 AI 解釋:用邊個 provider 由用戶決定(同報告/解卦共用 AI 設定),
 * 冇帶 `ai` 先行預設 Workers AI —— 預設可以,強制唔得。
 * 自定義人設唔適用於呢個短答案,所以只取 `ai` 部分。
 */
export function explainAi(body: unknown): ProviderOptions | undefined {
  return resolveServerAi({ ai: (body as { ai?: unknown } | null)?.ai });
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
  return `${base}|${JSON.stringify([provider, ai?.model ?? "", ai?.baseURL ?? ""])}`;
}
