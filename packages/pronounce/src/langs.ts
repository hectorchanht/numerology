/** 介面語言(只影響按鈕標籤/提示,不影響發音)。 */
export type PronounceLocale = "zht" | "zhs" | "en" | "ja" | "ko";

/**
 * 內建語言標籤:14 種常見 BCP-47 標籤 × 五種介面語言。
 * 使用者可用 PronounceButton 的 `langNames` prop 覆寫或追加任意標籤。
 */
export const DEFAULT_LANG_NAMES: Record<
  string,
  Record<PronounceLocale, string>
> = {
  "zh-HK": { zht: "廣東話", zhs: "广东话", en: "Cantonese", ja: "広東語", ko: "광둥어" },
  // 國語預設 zh-TW(Dawn-App-Playbook §E,台灣口音);zh-CN 只作可選標籤
  "zh-TW": { zht: "普通話", zhs: "普通话", en: "Mandarin", ja: "中国語（普通話）", ko: "중국어(표준어)" },
  "zh-CN": { zht: "普通話(中國)", zhs: "普通话(中国)", en: "Mandarin (Mainland)", ja: "中国語（普通話・中国大陸）", ko: "중국어(중국 본토)" },
  "en-US": { zht: "英語(美)", zhs: "英语(美)", en: "English (US)", ja: "英語（米国）", ko: "영어(미국)" },
  "en-GB": { zht: "英語(英)", zhs: "英语(英)", en: "English (UK)", ja: "英語（英国）", ko: "영어(영국)" },
  "ja-JP": { zht: "日語", zhs: "日语", en: "Japanese", ja: "日本語", ko: "일본어" },
  "ko-KR": { zht: "韓語", zhs: "韩语", en: "Korean", ja: "韓国語", ko: "한국어" },
  "es-ES": { zht: "西班牙語", zhs: "西班牙语", en: "Spanish", ja: "スペイン語", ko: "스페인어" },
  "fr-FR": { zht: "法語", zhs: "法语", en: "French", ja: "フランス語", ko: "프랑스어" },
  "de-DE": { zht: "德語", zhs: "德语", en: "German", ja: "ドイツ語", ko: "독일어" },
  "it-IT": { zht: "意大利語", zhs: "意大利语", en: "Italian", ja: "イタリア語", ko: "이탈리아어" },
  "pt-BR": { zht: "葡萄牙語(巴西)", zhs: "葡萄牙语(巴西)", en: "Portuguese (Brazil)", ja: "ポルトガル語（ブラジル）", ko: "포르투갈어(브라질)" },
  "ru-RU": { zht: "俄語", zhs: "俄语", en: "Russian", ja: "ロシア語", ko: "러시아어" },
  "th-TH": { zht: "泰語", zhs: "泰语", en: "Thai", ja: "タイ語", ko: "태국어" },
  "vi-VN": { zht: "越南語", zhs: "越南语", en: "Vietnamese", ja: "ベトナム語", ko: "베트남어" },
  "id-ID": { zht: "印尼語", zhs: "印尼语", en: "Indonesian", ja: "インドネシア語", ko: "인도네시아어" },
  "ms-MY": { zht: "馬來語", zhs: "马来语", en: "Malay", ja: "マレー語", ko: "말레이어" },
  "hi-IN": { zht: "印地語", zhs: "印地语", en: "Hindi", ja: "ヒンディー語", ko: "힌디어" },
};

/**
 * 內建按鈕角標(未列出的語言退回標籤基底大寫,如 "EN")。
 * 使用者可用 `langBadges` prop 覆寫。
 */
export const DEFAULT_LANG_BADGES: Record<string, string> = {
  "zh-HK": "粵",
  "zh-TW": "普",
  "zh-CN": "普",
};

/** 內建主題色(未列出的語言退回 iOS 藍)。使用者可用 `langColors` prop 覆寫。 */
export const DEFAULT_LANG_COLORS: Record<string, string> = {
  "zh-HK": "#0071e3", // iOS 藍
  "zh-TW": "#34c759", // iOS 綠
  "zh-CN": "#34c759",
};

export const FALLBACK_LANG_COLOR = "#0071e3";

/** 取某語言在某介面語言下的顯示名:自訂 > 內建 > 標籤本身。 */
export function getLangLabel(
  lang: string,
  locale: PronounceLocale,
  custom?: Partial<Record<string, Partial<Record<PronounceLocale, string>>>>,
): string {
  const hit = custom?.[lang]?.[locale] ?? DEFAULT_LANG_NAMES[lang]?.[locale];
  return hit ?? lang;
}

/** 取某語言的角標:自訂 > 內建 > 標籤基底大寫(如 "en-US" → "EN")。 */
export function getLangBadge(
  lang: string,
  custom?: Record<string, string>,
): string {
  const hit = custom?.[lang] ?? DEFAULT_LANG_BADGES[lang];
  if (hit) return hit;
  return lang.split("-")[0]!.toUpperCase();
}

/** 取某語言的主題色:自訂 > 內建 > 預設藍。 */
export function getLangColor(
  lang: string,
  custom?: Record<string, string>,
): string {
  return custom?.[lang] ?? DEFAULT_LANG_COLORS[lang] ?? FALLBACK_LANG_COLOR;
}

/** 預設語言清單:粵語 zh-HK + 國語 zh-TW(0.8.0 起國語由 zh-CN 改 zh-TW)。 */
export const DEFAULT_LANGS = ["zh-HK", "zh-TW"];
