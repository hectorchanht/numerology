"use client";

import { useLocale } from "@/lib/i18n";
import type { ProviderModels } from "@/lib/useProviderModels";

/**
 * 模型列表狀態行(設定頁與 pills 選單共用):查詢中=轉圈;失敗=provider 的真實原因;
 * 要 key 而未填=提示填 key;成功=「即時列表」。
 */
export function ModelListState({ list, hasKey }: { list: ProviderModels; hasKey: boolean }) {
  const { t } = useLocale();
  if (list.loading) {
    return (
      <span className="ai-picker-status" role="status" aria-label={t("settings.models.loading")}>
        <span className="ai-picker-spinner" aria-hidden="true" />
      </span>
    );
  }
  if (list.error && list.needsKey && !hasKey) {
    return <span className="ai-picker-status" role="status">{t("settings.models.addKey")}</span>;
  }
  if (list.error) {
    return (
      <span className="ai-picker-status err" role="alert">
        {t("settings.models.failed")}: {list.error}
        {list.models.length > 0 ? ` · ${t("settings.models.cached")}` : ""}
      </span>
    );
  }
  return <span className="ai-picker-status" role="status">{t("settings.models.live")}</span>;
}
