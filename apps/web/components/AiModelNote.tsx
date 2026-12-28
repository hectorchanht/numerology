"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale } from "@/lib/i18n";
import { currentKey, loadAi, saveAi, AI_SETTINGS_EVENT, type AiSettings } from "@/lib/aiSettings";
import {
  PROVIDER_META,
  normModelId,
} from "@/lib/providerMeta";
import { aiNoteParts, shortModelName } from "@/lib/aiNote";
import { pickerModels } from "@/lib/modelsClient";
import { useProviderModels } from "@/lib/useProviderModels";
import { FloatingCard, useFloatPopup } from "@/lib/floatPopup";
import { go } from "@/lib/nav";
import { Icon } from "@/components/Icon";
import { ModelListState } from "@/components/ModelListState";

/**
 * AI 按鈕旁邊嘅狀態 pills:provider / model / key 來源,三粒都撳得。
 * - provider pill:即場揀供應商(切換後用返該供應商的預設模型,同 SettingsPanel 一致)。
 * - model pill:即場揀模型(供應商即時列表,推薦置頂;custom 係自由輸入框,同 SettingsPanel 一致)。
 * - key pill:去設定頁(填 key 嘅入口)。
 * 改動經 saveAi 寫入同一 localStorage,Settings 改完會經 ai-settings-changed
 * 事件即時更新,之後嘅 AI call 即刻用新設定,唔使 refresh。
 */
export function AiModelNote({ style }: { style?: CSSProperties }) {
  const { t } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [s, setS] = useState<AiSettings>(() => loadAi());

  useEffect(() => {
    const refresh = () => setS(loadAi());
    window.addEventListener(AI_SETTINGS_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(AI_SETTINGS_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const providerRef = useRef<HTMLButtonElement | null>(null);
  const modelRef = useRef<HTMLButtonElement | null>(null);
  const providerPopup = useFloatPopup(providerRef);
  const modelPopup = useFloatPopup(modelRef);

  // 開 picker 即刻向 provider 查現有的全部模型。
  const list = useProviderModels(s.provider, currentKey(s), modelPopup.open);

  const meta = PROVIDER_META.find((p) => p.name === s.provider);
  const providerLabel = meta ? t(meta.shortKey) : s.provider;
  const parts = aiNoteParts(
    s,
    {
      siteFree: t("aiNote.siteFree"),
      free: t("aiNote.free"),
      yourKey: t("aiNote.yourKey"),
      noKey: t("aiNote.noKey"),
      defaultSuffix: t("aiNote.defaultSuffix"),
    },
    providerLabel,
  );
  // model pill:冇自選就顯示「預設」
  const modelLabel = s.model.trim()
    ? shortModelName(s.model.trim())
    : t("settings.models.default");

  const picked = s.model.trim();
  const models = pickerModels(list.provider === s.provider ? list.models : [], s.provider, picked);

  const set = (patch: Partial<AiSettings>) => saveAi({ ...s, ...patch });

  const selectProvider = (p: string) => {
    set({ provider: p, model: "" });
    providerPopup.setOpen(false);
  };

  const selectModel = (id: string) => {
    set({ model: id });
    modelPopup.setOpen(false);
  };

  const openSettings = () => {
    go("settings");
    if (pathname !== "/") router.push("/");
  };

  const toggleProvider = () => {
    modelPopup.setOpen(false);
    providerPopup.setOpen((v) => !v);
  };

  const toggleModel = () => {
    providerPopup.setOpen(false);
    modelPopup.setOpen((v) => !v);
  };

  return (
    <div className="ai-pills" style={style} aria-label={`${parts.provider} ${parts.model} ${parts.key}`}>
      <button
        type="button"
        ref={providerRef}
        className="pill"
        aria-haspopup="dialog"
        aria-expanded={providerPopup.open}
        onClick={toggleProvider}
      >
        {parts.provider}
      </button>
      <button
        type="button"
        ref={modelRef}
        className="pill model"
        aria-haspopup="dialog"
        aria-expanded={modelPopup.open}
        onClick={toggleModel}
      >
        {modelLabel}
      </button>
      <button
        type="button"
        className={`pill ${parts.keyTone}`}
        title={t("settings.title")}
        onClick={openSettings}
      >
        {parts.key}
      </button>

      {providerPopup.open && (
        <FloatingCard floatingRef={providerPopup.floatingRef} floatingStyles={providerPopup.floatingStyles}>
          <div className="ai-picker">
            <div className="hd">{t("settings.provider")}</div>
            {PROVIDER_META.map((p) => (
              <button
                key={p.name}
                type="button"
                className={`opt${p.name === s.provider ? " on" : ""}`}
                onClick={() => selectProvider(p.name)}
              >
                <span>{t(p.shortKey)}</span>
                {p.name === s.provider ? <span className="mk">✓</span> : null}
              </button>
            ))}
          </div>
        </FloatingCard>
      )}

      {modelPopup.open && (
        <FloatingCard floatingRef={modelPopup.floatingRef} floatingStyles={modelPopup.floatingStyles}>
          <div className="ai-picker">
            <div className="hd">{t("settings.model")}</div>
            {s.provider !== "custom" ? <ModelListState list={list} hasKey={currentKey(s) !== ""} /> : null}
            {s.provider === "custom" ? (
              <input
                type="text"
                placeholder={t("settings.modelNamePh")}
                aria-label={t("settings.modelName")}
                value={s.model}
                onChange={(e) => set({ model: e.target.value })}
              />
            ) : (
              [{ id: "" }, ...models].map((m: { id: string; free?: boolean }) => {
                const on = normModelId(m.id) === normModelId(picked);
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`opt${on ? " on" : ""}`}
                    onClick={() => selectModel(m.id)}
                  >
                    <span>
                      {m.id ? shortModelName(m.id) : t("settings.models.default")}
                      {m.free ? ` (${t("settings.freeTag")})` : ""}
                    </span>
                    {on ? <span className="mk">✓</span> : null}
                  </button>
                );
              })
            )}
          </div>
        </FloatingCard>
      )}
    </div>
  );
}

/**
 * 已有 AI 結果時:左邊模型 pills(可即場換模型)、右邊「重新生成」。
 * onRegen 由調用方帶 fresh 旗,服務端跳過緩存,同一模型都會出新一份。
 */
export function AiModelRegen({ onRegen, disabled }: { onRegen: () => void; disabled?: boolean }) {
  const { t } = useLocale();
  return (
    <div className="regen-row">
      <AiModelNote />
      <button
        type="button"
        className="btn secondary small"
        onClick={onRegen}
        disabled={disabled}
        title={t("report.regenModel")}
        aria-label={t("report.regenShort")}
      >
        <Icon name="refresh" />
        <span className="regen-lbl">{t("report.regenShort")}</span>
      </button>
    </div>
  );
}
