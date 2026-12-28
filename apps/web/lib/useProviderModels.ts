"use client";

import { useEffect, useRef, useState } from "react";
import { readModelsCache, writeModelsCache } from "./modelsCache.js";
import { requestModels, type ModelsAnswer } from "./modelsClient.js";

export interface ProviderModels extends ModelsAnswer {
  /** 呢份列表屬於邊個 provider(轉 provider 嗰刻可能仲係舊嗰個)。 */
  provider: string;
  loading: boolean;
}

/**
 * 某 provider 的即時模型列表。每次都向 provider 查;上次成功的列表只在等待或失敗時頂住,
 * 失敗時連同真實原因一齊交出,界面要兩樣都顯示。改 key 會重查(等停手 0.6 秒)。
 */
export function useProviderModels(provider: string, key: string, enabled = true): ProviderModels {
  const [state, setState] = useState<ProviderModels>({ provider: "", models: [], error: "", needsKey: false, loading: false });
  const asked = useRef("");
  useEffect(() => {
    if (!enabled || provider === "custom") return;
    const last = readModelsCache(provider) ?? [];
    setState({ provider, models: last, error: "", needsKey: false, loading: true });
    let cancelled = false;
    const typing = asked.current === provider;
    asked.current = provider;
    const timer = setTimeout(async () => {
      const got = await requestModels(provider, key);
      if (cancelled) return;
      if (!got.error) writeModelsCache(provider, got.models);
      setState({ ...got, provider, models: got.error ? last : got.models, loading: false });
    }, typing ? 600 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [provider, key, enabled]);
  return state;
}
