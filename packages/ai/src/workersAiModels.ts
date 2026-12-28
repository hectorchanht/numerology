/**
 * Workers AI 的預設模型(報告/對話共用)。可選模型不在此列出:由 Cloudflare 目錄即時查得(listModels)。
 *
 * 2026-10-23 起用 Mistral Small 3.1:唯一在「長簡體 prompt + 繁體指令」下穩定輸出繁體的模型
 * (Llama 3.1 8B 會被 prompt 的簡體錨定、無視語言指令)。代價是 neurons/token 約為 8B 的 3 倍。
 */
export const WORKERS_AI_DEFAULT_MODEL = "@cf/mistralai/mistral-small-3.1-24b-instruct";
