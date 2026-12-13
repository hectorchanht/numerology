/** @dawn-studio/pronounce — tiny any-language pronunciation kit (Web Speech API TTS). */
export {
  useSpeech,
  useVoices,
  splitSpeechSentences,
  resolveVoice,
  normalizeLangTag,
  ZH_HK,
  ZH_CN,
  DEFAULT_SPEECH_OPTIONS,
  type SpeechLang,
  type UseSpeechOptions,
} from "./useSpeech.js";
export {
  DEFAULT_LANGS,
  DEFAULT_LANG_NAMES,
  DEFAULT_LANG_BADGES,
  DEFAULT_LANG_COLORS,
  FALLBACK_LANG_COLOR,
  getLangLabel,
  getLangBadge,
  getLangColor,
  type PronounceLocale,
} from "./langs.js";
export {
  PronounceButton,
  DEFAULT_PRONOUNCE_BUTTON_OPTIONS,
  type PronounceButtonProps,
} from "./PronounceButton.js";
export {
  PronouncePair,
  DEFAULT_PRONOUNCE_PAIR_OPTIONS,
  type PronouncePairProps,
} from "./PronouncePair.js";
export { speechText } from "./speechText.js";
