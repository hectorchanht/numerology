import { isRecommended, normModelId, type FreeFlaggedModel } from "./providerMeta.js";

/** 前端向 /api/models 查列表 + 揀單排序。純函數,界面(SettingsPanel / AiModelNote)共用。 */

export interface ModelsAnswer {
  models: FreeFlaggedModel[];
  /** 真實失敗原因;空字串 = 成功。 */
  error: string;
  needsKey: boolean;
}

/** 查某 provider 的即時列表。不拋錯:網絡或伺服器失敗都以真實訊息放入 `error`。 */
export async function requestModels(
  provider: string,
  key: string,
  fetchImpl: (url: string, init?: RequestInit) => Promise<Response> = fetch,
): Promise<ModelsAnswer> {
  try {
    const res = await fetchImpl(`/api/models?provider=${encodeURIComponent(provider)}`, {
      headers: key ? { "X-AI-Key": key } : {},
      cache: "no-store",
    });
    const data = (await res.json().catch(() => null)) as Partial<ModelsAnswer> | null;
    const models = Array.isArray(data?.models) ? data.models : [];
    const error = data?.error || (res.ok && models.length > 0 ? "" : `HTTP ${res.status}`);
    return { models: error ? [] : models, error, needsKey: data?.needsKey === true };
  } catch (err) {
    return { models: [], error: err instanceof Error ? err.message : String(err), needsKey: false };
  }
}

/** 揀單:推薦置頂、其餘保持 provider 原序;正在用而列表沒有的模型補在最前(列表未到或查詢失敗時)。 */
export function pickerModels(models: FreeFlaggedModel[], provider: string, current: string): FreeFlaggedModel[] {
  const list = [...models].sort((a, b) => Number(isRecommended(provider, b.id)) - Number(isRecommended(provider, a.id)));
  const used = current.trim();
  return used && !hasModel(list, used) ? [{ id: used }, ...list] : list;
}

export function hasModel(models: { id: string }[], id: string): boolean {
  return models.some((m) => normModelId(m.id) === normModelId(id));
}
