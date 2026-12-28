/**
 * 上次成功查到的模型列表(瀏覽器,24h;Mac 60 秒):只在重新查詢期間或查詢失敗時頂住,見 useProviderModels。
 * 生成時撞到 MODEL_NOT_FOUND(模型下架)則由 StreamedReport 清空。
 */

type Models = { id: string; free?: boolean }[];

import { isMacProvider } from "./providerMeta.js";

const MODELS_CACHE_PREFIX = "numerology-models-live-";
const MODELS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAC_CACHE_TTL_MS = 60 * 1000;

function ttlFor(provider: string): number {
  return isMacProvider(provider) ? MAC_CACHE_TTL_MS : MODELS_CACHE_TTL_MS;
}

export function readModelsCache(provider: string): Models | null {
  try {
    const raw = window.localStorage.getItem(MODELS_CACHE_PREFIX + provider);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; models: Models };
    if (Date.now() - parsed.at > ttlFor(provider)) return null;
    return parsed.models;
  } catch {
    return null;
  }
}

export function writeModelsCache(
  provider: string,
  models: Models,
): void {
  try {
    window.localStorage.setItem(
      MODELS_CACHE_PREFIX + provider,
      JSON.stringify({ at: Date.now(), models }),
    );
  } catch {
    /* ignore */
  }
}

/** 清空全部 provider 的模型緩存(下次打開設置時重新拉取,已濾走下架模型)。 */
export function clearModelsCache(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith("numerology-models-")) keys.push(k);
    }
    for (const k of keys) window.localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}
