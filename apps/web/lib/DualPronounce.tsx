"use client";

import { PronouncePair, type SpeechLang } from "@dawn-studio/pronounce";
import { fixYijingSpeech } from "./speechText.js";

/** 粵 + 普 兩掣並排(共用 @dawn-studio/pronounce 嘅 PronouncePair);易經多音字先糾音。
 * 傳 readings 可在每粒掣上方顯示對應讀音(粵拼/拼音)。 */
const yijingFix = (text: string, lang: SpeechLang) =>
  lang === "zh-HK" || lang === "zh-CN" ? fixYijingSpeech(text, lang) : text;

export function DualPronounce({
  text,
  locale,
  mode = "single",
  readings,
}: {
  text: string;
  locale: "zht" | "zhs" | "en";
  mode?: "single" | "all";
  readings?: { "zh-HK"?: string; "zh-CN"?: string };
}) {
  return <PronouncePair text={text} locale={locale} mode={mode} readings={readings} transform={yijingFix} />;
}
