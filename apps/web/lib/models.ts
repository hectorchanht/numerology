import { listModels, ModelListError, MODEL_LIST_URLS } from "@dawn-studio/ai-cache";
import { deadModelIds, normDeadModelId, providerBaseUrl, providerNeedsKey, readDeadModels, sameBaseUrl } from "@numerology/ai";
import { filterRetired, isMacProvider } from "./providerMeta.js";

/**
 * 模型列表一律向 provider 實時查詢(conv-697):本 repo 不存任何模型名單,provider 上架/下架即時反映。
 * 查不到就把 provider 的原話交給前端(`error`),絕不拿內建名單頂替。
 */
export interface ModelEntry {
  id: string;
  /** 免費標記(便於界面標註)。 */
  free?: boolean;
}

export interface ModelsResult {
  provider: string;
  models: ModelEntry[];
  /** 查詢失敗的真實原因(已去除 key)。有 error 時 models 必為空。 */
  error?: string;
  /** provider 要 key,或不接受這個 key。 */
  needsKey?: boolean;
}

export interface FetchProviderModelsOpts {
  key?: string;
  baseUrl?: string;
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
  /** 服務端 KV(讀動態下架登記用);缺省則只濾 hardcode seed。 */
  kv?: unknown;
  /** 服務端注入的額外請求頭(如 Mac provider 的 Access service token);只送內建端點。 */
  accessHeaders?: Record<string, string>;
}

/** 只去官方端點 / binding 的 provider:請求方的 baseUrl 無效。 */
const OFFICIAL_ONLY = ["workers-ai", "anthropic"];

/**
 * 查某 provider 現時的模型列表。純函數(fetch 可注入,便於測試),不拋錯:失敗寫在 `error`。
 * key 只經請求頭發送,絕不出現在返回值/日誌中。mac-mlx(退役舊名)按 mac-llm 處理。
 */
export async function fetchProviderModels(
  provider: string,
  opts: FetchProviderModelsOpts = {},
): Promise<ModelsResult> {
  const name = normProviderAlias(provider);
  const builtin = providerBaseUrl(name);
  // 請求方自帶 baseUrl → 服務端的 Access token 不可跟去(規則同 provider.ts 的 resolveDef)。
  const wanted = OFFICIAL_ONLY.includes(name) ? undefined : opts.baseUrl?.trim();
  const callerEndpoint = !!wanted && !sameBaseUrl(wanted, builtin);
  try {
    const listed = await listModels(name, {
      apiKey: opts.key,
      baseUrl: callerEndpoint ? wanted : name in MODEL_LIST_URLS ? undefined : builtin,
      headers: callerEndpoint ? undefined : opts.accessHeaders,
      fetch: opts.fetchImpl,
    });
    // 下架模型直接移除(選了必 404):hardcode seed + KV 動態登記取並集。
    const dead = opts.kv ? deadModelIds(await readDeadModels(opts.kv), name) : new Set<string>();
    const models = filterRetired(listed.map((m) => (m.free ? { id: m.id, free: true } : { id: m.id })));
    const alive = models.filter((m) => !dead.has(normDeadModelId(m.id)));
    return { provider: name, models: alive.length > 0 ? alive : models };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    // Mac 經 Cloudflare Access:403 係閘口擋咗,唔係用戶要填 key。
    // 未填 key 時各家答法不一(Gemini 回 404),按註冊表判斷。
    const needsKey = !isMacProvider(name) && ((err instanceof ModelListError && err.needsKey) || (!opts.key?.trim() && providerNeedsKey(name)));
    return { provider: name, models: [], error, ...(needsKey ? { needsKey } : {}) };
  }
}

/** 退役 alias 正規化:mac-mlx(MLX 停用前的舊名) → mac-llm;其它小寫去空白原樣。 */
function normProviderAlias(provider: string): string {
  const n = provider.trim().toLowerCase();
  return n === "mac-mlx" ? "mac-llm" : n;
}
