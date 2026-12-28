"use client";

import { useEffect, useMemo, useState } from "react";
import { type AiSettings, DEFAULT_AI, currentKey, loadAi, saveAi, AI_SETTINGS_EVENT } from "@/lib/aiSettings";
import { useLocale, LocaleSwitch, type TKey } from "@/lib/i18n";
import { go } from "@/lib/nav";
import { Icon } from "@/components/Icon";
import {
  PROVIDER_META,
  FILTER_LABEL_KEYS,
  COST_LABEL_KEYS,
  filterProviders,
  filterModels,
  type ProviderFilter,
} from "@/lib/providerMeta";
import { hasModel, pickerModels } from "@/lib/modelsClient";
import { useProviderModels } from "@/lib/useProviderModels";
import { ModelListState } from "@/components/ModelListState";

const FILTER_ORDER: ProviderFilter[] = ["all", "nokey", "free", "paid", "recommended"];

export function SettingsPanel() {
  const { t } = useLocale();
  const [value, setValue] = useState<AiSettings>(DEFAULT_AI);
  const [filter, setFilter] = useState<ProviderFilter>("all");
  // 模型列表:實時向 provider 查;key 一改即重查。
  const list = useProviderModels(value.provider, currentKey(value));
  const { models, provider: modelsProvider } = list;

  // SettingsPanel 成日 mount 住(切 screen 只係隱藏),經 pills 改完設定要即時跟到,
  // 否則設定頁顯示舊值,一改嘢就會用舊值覆寫 pills 嘅改動。
  useEffect(() => {
    setValue(loadAi());
    const refresh = () => setValue(loadAi());
    window.addEventListener(AI_SETTINGS_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(AI_SETTINGS_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  // 頂部 filter 同時是模型 filter:免費/付費作用於模型下拉;推薦只留實測可用的高性價比模型。
  // 推薦模型置頂:長列表裡好用的先看到,其餘原序在後(不移除任何選項,不觸發自動切換)。
  const visibleModels = useMemo(
    () => pickerModels(filterModels(models, filter, value.provider), value.provider, ""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [models, filter, value.provider],
  );

  // 選中的 model 已不在 provider 的即時列表 → 改回預設;只是被 filter 濾走 → 切到第一個可見。
  // 只按「即時查到、而且屬於當前 provider」的列表判斷:查詢中或失敗時不動用戶的選擇。
  useEffect(() => {
    if (!value.model || value.provider === "custom" || list.loading || list.error) return;
    if (modelsProvider !== value.provider || hasModel(visibleModels, value.model)) return;
    set({ model: hasModel(models, value.model) ? visibleModels[0]!.id : "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleModels, value.provider, list]);

  function set(patch: Partial<AiSettings>) {
    const next = { ...value, ...patch };
    setValue(next);
    saveAi(next);
  }

  function selectProvider(p: string) {
    set({ provider: p, model: "" });
  }

  function selectFilter(f: ProviderFilter) {
    setFilter(f);
    const visible = filterProviders(f);
    // filter 後當前 provider 不可見 → 自動選中第一個可見的(保持 tab 恆有一選中)。
    if (!visible.some((p) => p.name === value.provider) && visible.length > 0) {
      selectProvider(visible[0]!.name);
    }
  }

  const visible = filterProviders(filter);
  const meta = PROVIDER_META.find((p) => p.name === value.provider) ?? PROVIDER_META[0]!;
  const modelLabel = (m: { id: string; free?: boolean }): string => {
    const key = `settings.m.${m.id}` as TKey;
    const hit = t(key);
    const base = hit === key ? m.id : hit;
    return m.free ? `${base} (${t("settings.freeTag")})` : base;
  };
  return (
    <>
      <h1 className="large">{t("settings.title")}</h1>
      <p className="lede">{t("settings.modelLabel")}</p>

      <h2 className="group-title">{t("settings.provider")}</h2>
      {/* filter chips */}
      <div className="strip" role="group" aria-label={t("settings.providerFilter")}>
        {FILTER_ORDER.map((f) => (
          <button
            key={f}
            type="button"
            className={`chip${filter === f ? " on" : ""}`}
            aria-pressed={filter === f}
            onClick={() => selectFilter(f)}
          >
            {t(FILTER_LABEL_KEYS[f])}
          </button>
        ))}
      </div>

      {/* provider tabs:只顯示短名 */}
      <div className="strip" role="group" aria-label={t("settings.provider")} style={{ marginTop: 8 }}>
        {visible.map((p) => (
          <button
            key={p.name}
            type="button"
            aria-pressed={value.provider === p.name}
            className={`chip${value.provider === p.name ? " on" : ""}`}
            onClick={() => selectProvider(p.name)}
          >
            {t(p.shortKey)}
          </button>
        ))}
      </div>

      {/* 屬性面板:選中 provider 的結構化屬性 + key + 模型 */}
      <div className="list prov-card">
        <div className="row plain">
          <span className="lbl">{t("settings.apiKey")}</span>
          <span className={`badge ${meta.needsKey ? "badge-warn" : "badge-ok"}`}>
            {meta.needsKey ? t("settings.prop.needKey") : t("settings.prop.noKey")}
          </span>
        </div>
        <div className="row plain">
          <span className="lbl">{t("settings.prop.cost")}</span>
          <span className="badge">{t(COST_LABEL_KEYS[meta.cost])}</span>
        </div>

        {meta.needsKey ? (
          <label className="row plain" htmlFor="key">
            <Icon name="key" className="ic" />
            <input
              id="key"
              type="password"
              autoComplete="off"
              placeholder={t("settings.apiKeyPh")}
              aria-label={t("settings.apiKey")}
              // 每個 provider 各記各的 key;沒填過 → 顯示為空,絕不顯示別的 provider 的 key。
              value={value.keys[value.provider] ?? ""}
              onChange={(e) => set({ keys: { ...value.keys, [value.provider]: e.target.value } })}
            />
            {meta.signup ? (
              <a className="row-link" href={meta.signup} target="_blank" rel="noreferrer">
                {t("settings.apply")}
              </a>
            ) : null}
          </label>
        ) : null}

        {value.provider === "custom" ? (
          <>
            <label className="row plain stack" htmlFor="base">
              <span className="lbl">{t("settings.baseUrl")}</span>
              <input
                id="base"
                type="text"
                placeholder="https://.../v1"
                value={value.baseURL}
                onChange={(e) => set({ baseURL: e.target.value })}
              />
            </label>
            <label className="row plain stack" htmlFor="model">
              <span className="lbl">{t("settings.modelName")}</span>
              <input
                id="model"
                type="text"
                placeholder={t("settings.modelNamePh")}
                value={value.model}
                onChange={(e) => set({ model: e.target.value })}
              />
            </label>
          </>
        ) : (
          <div className="row plain stack">
            <label className="lbl" htmlFor="model2">{t("settings.model")}</label>
            <ModelListState list={list} hasKey={currentKey(value) !== ""} />
            <select
              id="model2"
              value={value.model}
              onChange={(e) => set({ model: e.target.value })}
            >
              <option value="">{t("settings.models.default")}</option>
              {pickerModels(visibleModels, value.provider, value.model).map((m) => (
                <option key={m.id} value={m.id}>
                  {modelLabel(m)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <p className="note">{t(meta.noteKey)}</p>

      {/* 自定義 AI 人設 / 系統提示:空 = 用默認;非空則追加為 system 末塊,優先級最高 */}
      <div className="group-head">
        <h2 className="group-title"><label htmlFor="persona">{t("settings.personaLabel")}</label></h2>
        <button
          type="button"
          className="icon-btn"
          onClick={() => set({ systemPrompt: "" })}
          aria-label={t("settings.personaReset")}
          title={t("settings.personaReset")}
        >
          <Icon name="refresh" small />
        </button>
      </div>
      <textarea
        id="persona"
        className="prompt"
        rows={4}
        placeholder={t("settings.personaPh")}
        value={value.systemPrompt}
        onChange={(e) => set({ systemPrompt: e.target.value })}
      />

      <p className="note">
        {t("settings.noteA")}
        <b>{t("settings.noteB")}</b>
        {t("settings.noteC")}
      </p>

      <h2 className="group-title">{t("settings.general")}</h2>
      <div className="list">
        <div className="row">
          <Icon name="lang" className="ic" />
          <span className="lbl">{t("settings.language")}</span>
          <LocaleSwitch />
        </div>
        <button type="button" className="row" onClick={() => go("history")}>
          <Icon name="history" className="ic" />
          <span className="lbl">{t("history.title")}</span>
          <Icon name="chev" small className="chev" />
        </button>
      </div>
    </>
  );
}
