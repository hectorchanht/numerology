import type { AiLocale } from "@numerology/ai";
import type { Hexagram, ScienceNote, YijingInterp } from "@numerology/knowledge";

/**
 * 日文、韓文語言包(按需載入)。繁、簡、英三本字典仍在主 bundle;ja / ko 揀咗先下載。
 * 一包齊晒:UI 文案、易經文案、術語釋義、命盤短詞、地名、頁面外殼(footer / title)。
 * 載入前用繁體(server render 都係繁體,少閃一次);下載失敗就用英文,唔會空白。
 */
export type PackLocale = "ja" | "ko";
export interface LocalePack {
  /** i18n.ts 嘅 key → 文案 */
  ui: Record<string, string>;
  /** yijingStrings.ts 嘅 id → 文案 */
  yijing: Record<string, string>;
  /** 術語(繁體)→ 一句釋義 */
  glossary: Record<string, string>;
  /** 命盤短詞(繁體)→ 當地寫法 */
  terms: Record<string, string>;
  /** 卦名、六親、六獸(繁體)→ 當地寫法:只作整詞配對,唔拆字 */
  names: Record<string, string>;
  /** 地名(繁體)→ 當地寫法 */
  places: Record<string, string>;
  /** 頁面外殼嘅整句(footer、<title>、首頁宣言) */
  page: Record<string, string>;
  /** 科學筆記 id → 論點 */
  science: Record<string, string>;
  /** 六十四卦現代解讀(繁體原文)→ 譯文;吉卦事業一條以 {core} 代入該卦核心 */
  interp: Record<string, string>;
}

const loaders: Record<PackLocale, () => Promise<{ default: LocalePack }>> = {
  ja: () => import("./locales/ja.js"),
  ko: () => import("./locales/ko.js"),
};

const packs: Partial<Record<PackLocale, LocalePack>> = {};
const failed = new Set<PackLocale>();
const pending: Partial<Record<PackLocale, Promise<void>>> = {};
const listeners = new Set<() => void>();
let version = 0;

const isPackLocale = (l: string): l is PackLocale => l === "ja" || l === "ko";

/** 已載入嘅語言包;繁簡英或者未載入 → undefined。 */
export function getPack(locale: string): LocalePack | undefined {
  return isPackLocale(locale) ? packs[locale] : undefined;
}

/** 無語言包時用邊本字典:載入中跟 server 出嘅繁體,失敗就英文。 */
export function baseDict(locale: AiLocale): "zht" | "zhs" | "en" {
  if (locale !== "ja" && locale !== "ko") return locale;
  return packs[locale] || failed.has(locale) ? "en" : "zht";
}

/** 載入語言包(重複調用共用同一 promise,永不 reject;失敗後再揀會再試)。 */
export function loadPack(locale: string): Promise<void> {
  if (!isPackLocale(locale) || packs[locale]) return Promise.resolve();
  return (pending[locale] ??= loaders[locale]()
    .then((m) => {
      packs[locale] = m.default;
      failed.delete(locale);
    })
    .catch((e: unknown) => {
      failed.add(locale);
      console.warn(`語言包 ${locale} 載入失敗,暫用英文`, e);
    })
    .then(() => {
      delete pending[locale];
      version++;
      listeners.forEach((fn) => fn());
    }));
}

export function subscribePacks(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const packVersion = (): number => version;

const fill = (tpl: string, vars: Record<string, string | number>) => tpl.replace(/\{(\w+)\}/g, (m, k: string) => String(vars[k] ?? m));

const DIGITS = "〇一二三四五六七八九";
const MONTHS = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "臘"];
/** 「一九九〇年閏五月廿三」→ 數字(lunar-javascript / iztro 嘅農曆寫法)。 */
function lunarDate(s: string): { leap: boolean; vars: Record<string, string | number> } | null {
  const m = /^([〇零一二三四五六七八九]{4})年(閏?)(正|[二三四五六七八九十冬臘])月(初十|二十|三十|[初十廿][一二三四五六七八九])$/.exec(s);
  if (!m) return null;
  const y = [...m[1]!.replace(/零/g, "〇")].map((c) => DIGITS.indexOf(c)).join("");
  const d = { 初十: 10, 二十: 20, 三十: 30 }[m[4]!] ?? "初十廿".indexOf(m[4]![0]!) * 10 + DIGITS.indexOf(m[4]![1]!);
  return { leap: m[2] === "閏", vars: { y, m: MONTHS.indexOf(m[3]!) + 1, d } };
}

const GANZHI = "甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥";

/** 一段漢字能否完全由短詞組成(長詞優先,干支照用漢字);唔得就 null。 */
function splitTerms(s: string, terms: Record<string, string>, joiner: string): string | null {
  const out: string[] = [];
  let gz = "";
  const flush = () => {
    if (gz) out.push(gz);
    gz = "";
  };
  for (let i = 0; i < s.length; ) {
    let n = Math.min(6, s.length - i);
    while (n > 0 && !terms[s.slice(i, i + n)]) n--;
    if (n > 0) {
      flush();
      out.push(terms[s.slice(i, i + n)]!);
      i += n;
    } else if (GANZHI.includes(s[i]!)) {
      gz += s[i++];
    } else return null;
  }
  flush();
  return out.join(joiner);
}

/**
 * 命盤短詞 → 當地寫法。全譯或者全留:有一截查唔到(推算步驟、古籍原文)就成句照出漢字,
 * 唔會半句韓文半句中文。
 */
export function localTerm(hant: string, locale: string): string {
  const pack = getPack(locale);
  if (!pack || !hant) return hant;
  // Next 標題模板會再加一次「· 知命」
  const key = hant.trim().replace(/ · 知命 · 知命$/, " · 知命");
  const whole = pack.terms[key] ?? pack.names[key] ?? pack.page[key];
  if (whole) return hant.trim() === key ? hant.replace(key, () => whole) : whole;
  const date = lunarDate(key);
  if (date) return fill(pack.page[date.leap ? "{y}年閏{m}月{d}日(農曆)" : "{y}年{m}月{d}日(農曆)"] ?? hant, date.vars);
  const luck = /^(\d+)年(\d+)月(\d+)天後起運$/.exec(key);
  if (luck) return fill(pack.page["{y}年{m}月{d}天後起運"] ?? hant, { y: luck[1]!, m: luck[2]!, d: luck[3]! });
  let complete = true;
  const out = hant.replace(/[\u4e00-\u9fff]+/g, (run) => {
    const r = pack.terms[run] ?? splitTerms(run, pack.terms, locale === "ko" ? " " : "");
    if (r === null) complete = false;
    return r ?? run;
  });
  return complete ? out : hant;
}

/**
 * 夾住數據嘅短句模板(繁體寫法做 key,例:「{z}時」)。其他語言行返 zT,ja / ko 查語言包。
 * vars 要已經係顯示字。
 */
export function phrase(tpl: string, locale: string, zT: (s: string) => string, vars: Record<string, string | number>): string {
  const text = getPack(locale)?.page[tpl] ?? zT(tpl);
  return fill(text, vars);
}

/** 一卦嘅現代解讀。ja / ko 查語言包,欠一條就嗰條用英文;其他語言照原文。 */
export function interpText(hex: Hexagram, field: keyof YijingInterp, locale: AiLocale): string {
  const pack = getPack(locale);
  if (!pack) return hex[baseDict(locale)][field];
  const src = hex.zht[field];
  const direct = pack.interp[src];
  if (direct) return direct;
  const tpl = field === "career" && src.startsWith(CAREER_GOOD[0]) && src.endsWith(CAREER_GOOD[1]) ? pack.interp[CAREER_GOOD.join("{core}")] : undefined;
  const core = pack.interp[hex.zht.coreMeaning];
  return tpl && core ? fill(tpl, { core }) : hex.en[field];
}
const CAREER_GOOD = ["事業運勢向好。", "此時宜把握時機，主動進取——推進項目、爭取晉升或開拓新局皆有利，但須持正以行，不可恃強冒進。"] as const;

/** 科學筆記嘅論點。 */
export function claimText(note: ScienceNote, locale: AiLocale): string {
  return getPack(locale)?.science[note.id] ?? note.claim[baseDict(locale)];
}
