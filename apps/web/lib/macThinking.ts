import type { ProviderOptions } from "@numerology/ai";
import { isMacProvider } from "./providerMeta.js";

/**
 * Mac 本地推理模型(qwen3:30b 等)被壓制思考時,會將規劃獨白寫入正文(無標記,事後拆唔到)。
 * 所以 Mac 一律捕捉思考:模型照諗,思考入 <think> 段,由 splitThinking / streamAnswer 抽走。
 * 其他 provider 維持壓制。
 */
export function withMacThinking(ai: ProviderOptions | undefined): ProviderOptions | undefined {
  return ai?.provider && isMacProvider(ai.provider) ? { ...ai, captureThinking: true } : ai;
}

/** 捕捉思考時同一 budget 要裝思考 + 正文;數值同報告分節(SECTION_MAX_TOKENS)一致。 */
const THINKING_MAX_TOKENS = 6000;

/** 輸出上限:冇捕捉思考就用原本上限。 */
export function answerMaxTokens(ai: ProviderOptions | undefined, normal: number): number {
  return ai?.captureThinking ? THINKING_MAX_TOKENS : normal;
}
