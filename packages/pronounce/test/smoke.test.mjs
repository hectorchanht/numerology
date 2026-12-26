import { test } from "node:test";
import assert from "node:assert/strict";
import {
  useSpeech,
  splitSpeechSentences,
  PronounceButton,
  speechText,
} from "../dist/index.js";

test("exports useSpeech hook", () => {
  assert.equal(typeof useSpeech, "function");
});

test("exports PronounceButton component", () => {
  assert.equal(typeof PronounceButton, "function");
});

test("splitSpeechSentences:按中英句讀切分(超 maxLen 才另起)", () => {
  assert.deepEqual(
    splitSpeechSentences("你好世界這是第一句。再見世界這是第二句。", 12),
    ["你好世界這是第一句。", "再見世界這是第二句。"],
  );
  assert.deepEqual(splitSpeechSentences("短。句。", 120), ["短。 句。"]);
});

test("splitSpeechSentences:空字串 → []", () => {
  assert.deepEqual(splitSpeechSentences("   "), []);
});

test("splitSpeechSentences:過短合併(不超過 maxLen 不另起)", () => {
  const parts = splitSpeechSentences("甲。乙。丙。", 10);
  assert.ok(parts.length <= 2, `實得 ${parts.length}: ${JSON.stringify(parts)}`);
  assert.equal(parts.join("").replace(/ /g, ""), "甲。乙。丙。");
});

test("splitSpeechSentences:超長無標點硬切", () => {
  const s = "a".repeat(300);
  const parts = splitSpeechSentences(s, 120);
  assert.ok(parts.length >= 2, `應切成多段,實得 ${parts.length}`);
  assert.equal(parts.join("").replace(/ /g, ""), s);
});

test("splitSpeechSentences:換行亦切分", () => {
  assert.deepEqual(splitSpeechSentences("第一行\n第二行"), ["第一行", "第二行"]);
});

test("speechText:strip markdown 保留文字", () => {
  assert.equal(speechText("## 標題\n**粗體**同*斜體*"), "標題\n粗體同斜體");
  assert.equal(speechText("[連結](https://x.com)同`code`"), "連結同code");
  assert.equal(speechText("```js\nconst a = 1;\n```\n留低呢句"), "留低呢句");
  assert.equal(speechText("- 第一項\n- 第二項"), "第一項\n第二項");
  assert.equal(speechText("> 引用\n普通"), "引用\n普通");
});

test("speechText:空/純文字 pass-through", () => {
  assert.equal(speechText("   "), "");
  assert.equal(speechText("你好世界"), "你好世界");
});

import {
  resolveVoice,
  normalizeLangTag,
  useVoices,
  getLangLabel,
  getLangBadge,
  getLangColor,
  DEFAULT_LANGS,
  ZH_HK,
  ZH_TW,
} from "../dist/index.js";

test("exports new v0.4.0 symbols", () => {
  assert.equal(typeof useVoices, "function");
  assert.equal(typeof resolveVoice, "function");
  assert.equal(typeof getLangLabel, "function");
  assert.equal(typeof getLangBadge, "function");
  assert.equal(typeof getLangColor, "function");
  assert.deepEqual(DEFAULT_LANGS, ["zh-HK", "zh-TW"]);
  assert.equal(ZH_HK, "zh-HK");
  assert.equal(ZH_TW, "zh-TW");
});

const FAKE_VOICES = [
  { name: "Google 粵語（香港）", lang: "zh-HK", voiceURI: "uri-yue" },
  { name: "Google 國語（中國）", lang: "zh-CN", voiceURI: "uri-cmn" },
  { name: "Mei-Jia", lang: "zh-TW", voiceURI: "uri-tw" },
  { name: "Samantha", lang: "en-US", voiceURI: "uri-en" },
];

test("resolveVoice:指定 voice 名/URI 精確匹配", () => {
  assert.equal(resolveVoice(FAKE_VOICES, "zh-HK", "Samantha").name, "Samantha");
  assert.equal(resolveVoice(FAKE_VOICES, "en-US", "uri-yue").lang, "zh-HK");
});

test("resolveVoice:lang 精確匹配 → 基底匹配 → undefined", () => {
  assert.equal(resolveVoice(FAKE_VOICES, "zh-HK").name, "Google 粵語（香港）");
  // 國語:有台灣聲即用台灣聲
  assert.equal(resolveVoice(FAKE_VOICES, "zh-TW").name, "Mei-Jia");
  // 裝置無台灣聲:退回同組國語 zh-CN(唔再退去粵語,寧可有聲)
  assert.equal(resolveVoice(FAKE_VOICES.filter((v) => v.lang !== "zh-TW"), "zh-TW").lang, "zh-CN");
  assert.equal(resolveVoice(FAKE_VOICES, "ja-JP"), undefined);
  // 下劃線分隔亦正規化
  assert.equal(resolveVoice(FAKE_VOICES, "en_US").name, "Samantha");
});

test("resolveVoice:中文變體絕不跨組 fallback(國語唔可以用粵語 voice 讀)", () => {
  const yueOnly = [{ name: "Sin-ji", lang: "zh-HK", voiceURI: "uri-yue" }];
  // 無國語 voice:寧願 undefined(等瀏覽器按 utterance.lang 處理),唔好拎粵語 voice 讀國語
  assert.equal(resolveVoice(yueOnly, "zh-CN"), undefined);
  assert.equal(resolveVoice(yueOnly, "zh-TW"), undefined);
  assert.equal(resolveVoice(yueOnly, "zh-HK").name, "Sin-ji");
  // yue-HK 視同 zh-HK(新版 macOS 欣欣上報 yue-HK)
  const yueTag = [{ name: "Sin-ji", lang: "yue-HK", voiceURI: "uri-yue" }];
  assert.equal(resolveVoice(yueTag, "zh-HK").name, "Sin-ji");
  assert.equal(resolveVoice(yueTag, "zh-CN"), undefined);
});

test("normalizeLangTag:下劃線 → 連字號", () => {
  assert.equal(normalizeLangTag("zh_HK"), "zh-HK");
  assert.equal(normalizeLangTag("en-US"), "en-US");
});

test("getLangLabel:內建/自訂/退回標籤", () => {
  assert.equal(getLangLabel("zh-HK", "zht"), "廣東話");
  assert.equal(getLangLabel("ja-JP", "en"), "Japanese");
  assert.equal(
    getLangLabel("zh-HK", "zht", { "zh-HK": { zht: "白話" } }),
    "白話",
  );
  assert.equal(getLangLabel("xx-YY", "en"), "xx-YY");
});

test("getLangBadge:內建/自訂/基底大寫", () => {
  assert.equal(getLangBadge("zh-HK"), "粵");
  assert.equal(getLangBadge("en-US"), "EN");
  assert.equal(getLangBadge("en-US", { "en-US": "美" }), "美");
});

test("getLangColor:內建/自訂/退回預設藍", () => {
  assert.equal(getLangColor("zh-HK"), "#0071e3");
  assert.equal(getLangColor("ja-JP"), "#0071e3");
  assert.equal(getLangColor("ja-JP", { "ja-JP": "#ff0000" }), "#ff0000");
});

// CONFIG-SURFACE (conv-458): every setting's default is an exported, frozen value
// the code actually uses — no hidden constants.
import { DEFAULT_SPEECH_OPTIONS, DEFAULT_PRONOUNCE_BUTTON_OPTIONS } from "../dist/index.js";

test("DEFAULT_SPEECH_OPTIONS:凍結 + 全部鍵", () => {
  assert.ok(Object.isFrozen(DEFAULT_SPEECH_OPTIONS));
  assert.deepEqual(Object.keys(DEFAULT_SPEECH_OPTIONS).sort(), ["maxSentenceLength", "pitch", "rate", "volume"]);
});

test("DEFAULT_PRONOUNCE_BUTTON_OPTIONS:凍結 + 預設粵/普(向後兼容)", () => {
  assert.ok(Object.isFrozen(DEFAULT_PRONOUNCE_BUTTON_OPTIONS));
  assert.deepEqual([...DEFAULT_PRONOUNCE_BUTTON_OPTIONS.langs], ["zh-HK", "zh-TW"]);
  assert.equal(DEFAULT_PRONOUNCE_BUTTON_OPTIONS.size, 32);
  assert.equal(DEFAULT_PRONOUNCE_BUTTON_OPTIONS.longPressMs, 550);
});

test("splitSpeechSentences 預設上限 = DEFAULT_SPEECH_OPTIONS.maxSentenceLength", () => {
  const s = "一二三四五。".repeat(60) + "a".repeat(500);
  assert.deepEqual(splitSpeechSentences(s), splitSpeechSentences(s, DEFAULT_SPEECH_OPTIONS.maxSentenceLength));
  assert.notDeepEqual(splitSpeechSentences(s), splitSpeechSentences(s, 40));
});

// conv-454 T16 seam:中文發音面必須粵、普兩掣並排;PronouncePair 少一掣即 fail
// PronounceButton 無 speechSynthesis 即 return null:SSR 測試前裝一個最細 stub
const withSpeech = (fn) => {
  const had = "window" in globalThis, prev = globalThis.window;
  globalThis.window = { speechSynthesis: { getVoices: () => [] }, addEventListener() {}, removeEventListener() {} };
  try { return fn(); } finally { if (had) globalThis.window = prev; else delete globalThis.window; }
};
test("PronouncePair:預設渲染 粵 + 普 兩個掣,每掣一語,transform 逐語言套用", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { PronouncePair, DEFAULT_PRONOUNCE_PAIR_OPTIONS } = await import("../dist/index.js");
  assert.deepEqual([...DEFAULT_PRONOUNCE_PAIR_OPTIONS.langs], ["zh-HK", "zh-TW"]);
  const seen = [];
  const html = withSpeech(() => renderToStaticMarkup(
    createElement(PronouncePair, {
      text: "乾",
      locale: "zht",
      transform: (t, lang) => (seen.push(lang), t),
      readings: { "zh-HK": "kin4", "zh-TW": "qián" },
    }),
  ));
  const buttons = html.match(/<button\b/g) ?? [];
  assert.equal(buttons.length, 2, `應有兩個掣,實得 ${buttons.length}: ${html}`);
  assert.deepEqual(seen, ["zh-HK", "zh-TW"]);
  assert.ok(html.includes("粵") && html.includes("普"), "兩掣角標 粵/普 都要見到");
  assert.ok(html.includes("kin4") && html.includes("qián"), "逐語言讀音標註");
  assert.ok(html.indexOf("粵") < html.indexOf("普"), "粵先普後");
});

test("PronouncePair:langs 自訂順序(簡體介面 普先粵後)", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { PronouncePair } = await import("../dist/index.js");
  const html = withSpeech(() => renderToStaticMarkup(
    createElement(PronouncePair, { text: "你好", locale: "zhs", langs: ["zh-TW", "zh-HK"] }),
  ));
  assert.equal((html.match(/<button\b/g) ?? []).length, 2);
  assert.ok(html.indexOf("普") < html.indexOf("粵"));
});

// conv-481 L1 seam(Dawn-App-Playbook §E):國語朗讀聲一律 zh-TW;任何預設清單出現 zh-CN / cmn-CN / zh-Hans 即 fail
test("L1:所有預設國語聲 = zh-TW,粵語 zh-HK 不變", async () => {
  const { DEFAULT_PRONOUNCE_PAIR_OPTIONS } = await import("../dist/index.js");
  const lists = {
    DEFAULT_LANGS,
    "DEFAULT_PRONOUNCE_BUTTON_OPTIONS.langs": [...DEFAULT_PRONOUNCE_BUTTON_OPTIONS.langs],
    "DEFAULT_PRONOUNCE_PAIR_OPTIONS.langs": [...DEFAULT_PRONOUNCE_PAIR_OPTIONS.langs],
  };
  for (const [name, langs] of Object.entries(lists)) {
    assert.ok(langs.includes("zh-TW"), `${name} 要有 zh-TW: ${langs}`);
    assert.ok(langs.includes("zh-HK"), `${name} 粵語 zh-HK 要保留: ${langs}`);
    assert.ok(!langs.some((l) => /^(zh-CN|cmn-CN|zh-Hans|zh-SG)$/i.test(l)), `${name} 唔可以有大陸國語聲: ${langs}`);
  }
  assert.equal(getLangLabel("zh-TW", "zht"), "普通話");
  assert.equal(getLangBadge("zh-TW"), "普");
});

// conv-677 T37 seam:長按 / 右鍵嘅語言選單必須另有睇得見嘅掣;拎走語言掣即 fail
test("PronounceButton:多語言有可見語言掣,單語言冇", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const render = (props) => withSpeech(() => renderToStaticMarkup(createElement(PronounceButton, { text: "你好", ...props })));
  const multi = render({ locale: "en", langs: ["en-US", "ja-JP"] });
  const menuBtn = (multi.match(/<button\b[^>]*>/g) ?? []).filter((b) => b.includes('aria-haspopup="true"'));
  assert.equal(menuBtn.length, 1, `應有一個語言掣: ${multi}`);
  assert.match(menuBtn[0], /aria-label="switch language:English \(US\)"/);
  assert.match(multi, /EN<svg/, "語言掣要有字同 ▾");
  assert.equal((render({ langs: ["zh-HK"] }).match(/<button\b/g) ?? []).length, 1);
});
