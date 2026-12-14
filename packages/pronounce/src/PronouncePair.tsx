"use client";

// data-design-lint="skip" — T16 (conv-454):此檔即係「粵 + 普 兩掣」實作本身;內部逐語言 map 出
// 單語 PronounceButton,靜態 lint 睇唔到 langs={[lang]} 係邊種聲。兩掣由 test/smoke.test.mjs 守住。

import { PronounceButton, type PronounceButtonProps } from "./PronounceButton.js";
import { ZH_HK, ZH_TW, type SpeechLang } from "./useSpeech.js";

/** PronouncePair 的預設值(凍結):粵先普後,間距 0.35rem。 */
export const DEFAULT_PRONOUNCE_PAIR_OPTIONS = Object.freeze({
  langs: Object.freeze([ZH_HK, ZH_TW]) as readonly SpeechLang[],
  gap: "0.35rem",
});

export interface PronouncePairProps
  extends Omit<PronounceButtonProps, "langs" | "defaultLang" | "controlledLang" | "onLangChange" | "reading"> {
  /** 並排的語言,一語一掣。預設 ["zh-HK","zh-TW"](粵、普)。 */
  langs?: readonly SpeechLang[];
  /** 逐語言改寫朗讀文字(如多音字糾音);不傳則原文照讀。 */
  transform?: (text: string, lang: SpeechLang) => string;
  /** 逐語言讀音標註(粵拼/拼音),顯示於對應掣上方。 */
  readings?: Partial<Record<string, string>>;
  /** 兩掣間距,預設 0.35rem。 */
  gap?: string;
}

/**
 * 一語一掣並排(預設 粵 + 普):每掣只有一個語言,唔使右鍵/長按切換。
 * 中文發音面(彈窗、卦頁、字典、報告朗讀)一律用此,唔好只放一個 PronounceButton。
 */
export function PronouncePair({
  text,
  langs = DEFAULT_PRONOUNCE_PAIR_OPTIONS.langs,
  transform,
  readings,
  gap = DEFAULT_PRONOUNCE_PAIR_OPTIONS.gap,
  ...rest
}: PronouncePairProps) {
  const list = langs.length > 0 ? langs : DEFAULT_PRONOUNCE_PAIR_OPTIONS.langs;
  return (
    <span
      data-pronounce-pair=""
      style={{ display: "inline-flex", gap, alignItems: "flex-start", flex: "none" }}
    >
      {list.map((lang) => (
        <PronounceButton
          key={lang}
          {...rest}
          text={transform ? transform(text, lang) : text}
          langs={[lang]}
          defaultLang={lang}
          reading={readings?.[lang]}
        />
      ))}
    </span>
  );
}
