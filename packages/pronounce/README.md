# @dawn-studio/pronounce

Tiny reusable **any-language** pronunciation button for any React project.

- **Zero-cost TTS** — browser Web Speech API, any BCP-47 language tag
  (`zh-HK`, `en-US`, `ja-JP`, `ko-KR`, `es-ES`…), on-device, no API key, no AI budget.
- **Every setting is yours** — languages list, labels, corner badge, theme color per language,
  rate / pitch / volume, explicit voice (`name`/`voiceURI`) or a custom `pickVoice` function,
  controlled or uncontrolled language selection. Nothing is hardcoded to Cantonese/Mandarin anymore.
- **Physics micro-interactions** — Framer Motion `whileTap` spring press, dual ripple rings while playing, `AnimatePresence` icon morph.
- **One 32px icon button** — click plays/stops. With two or more `langs`, a visible language button beside it
  (current badge + ▾, e.g. 粵/普/EN/JA…) opens the switch menu; right-click / long-press is a shortcut to the same menu.
  With one language there is nothing to switch: a corner badge names it, no menu, no gesture.

## Install

```bash
npm install @dawn-studio/pronounce
# peer deps (your app provides these):
npm install react framer-motion
```

No Tailwind needed — all styling is inline, colors via CSS variables
(`--card`, `--card-2`, `--card-3`, `--sep`, `--label`, `--label-2`, `--fill`, `--pop-shadow`)
so it adapts to your theme (dark/light). Undefined vars fall back to browser defaults.

## Usage

```tsx
import { PronounceButton } from "@dawn-studio/pronounce";

// default: Cantonese (zh-HK) + Mandarin (zh-TW, Taiwan voice — since 0.8.0)
<PronounceButton text="你好" locale="zht" />;

// any languages, fully configured
<PronounceButton
  text="Hello world"
  locale="en"
  mode="all"
  langs={["en-US", "ja-JP", "zh-HK"]}
  defaultLang="en-US"
  speechOptions={{ rate: 0.95, pitch: 1.1, voice: "Google US English" }}
  onLangChange={(lang) => console.log("switched to", lang)}
/>;
```

## Options

Every setting is exposed; every default is exported as a frozen object, so you
read or spread it instead of copying numbers:

```ts
import { DEFAULT_PRONOUNCE_BUTTON_OPTIONS, DEFAULT_SPEECH_OPTIONS } from "@dawn-studio/pronounce";
<PronounceButton text="hi" speechOptions={{ ...DEFAULT_SPEECH_OPTIONS, rate: 0.9 }} />;
```

`PronounceButton` props (defaults in `DEFAULT_PRONOUNCE_BUTTON_OPTIONS`):

| prop             | type                                              | default              | notes                                                        |
| ---------------- | ------------------------------------------------- | -------------------- | ------------------------------------------------------------ |
| `text`           | `string`                                          | —                    | text to speak (required)                                     |
| `locale`         | `"zht" \| "zhs" \| "en"`                           | `"zht"`              | UI labels only (not the voice)                               |
| `mode`           | `"single" \| "all"`                               | `"single"`           | `"all"` splits long text into queued sentences               |
| `langs`          | `string[]`                                        | `["zh-HK","zh-TW"]`  | any BCP-47 tags; the switch menu lists exactly these         |
| `defaultLang`    | `string`                                          | `langs[0]`           | initial language                                             |
| `controlledLang` | `string`                                          | —                    | fully parent-controlled language (with `onLangChange`)        |
| `onLangChange`   | `(lang: string) => void`                           | —                    | fires when the user picks a language from the menu           |
| `langNames`      | `{ [tag]: { zht, zhs, en } }`                      | built-in 18 langs    | override/add display names per UI locale                     |
| `langBadges`     | `{ [tag]: string }`                               | 粵/普, else `EN`…    | corner badge text per language                               |
| `langColors`     | `{ [tag]: string }`                               | blue/green, else blue| theme color per language (button, ripples, menu highlight)   |
| `speechOptions`  | `UseSpeechOptions`                                | —                    | `rate`, `pitch`, `volume`, `voice` (name/voiceURI), `pickVoice` |
| `reading`        | `string`                                          | —                    | pronunciation label (pinyin/jyutping/romaji…) shown above the button; caller supplies the correct reading for the active language |
| `size`           | `number`                                          | `32`                 | button diameter, px                                          |
| `longPressMs`    | `number`                                          | `550`                | touch long-press time that opens the language menu, ms       |

`useSpeech(options)` / `speechOptions` (defaults in `DEFAULT_SPEECH_OPTIONS`):

| option              | type                               | default | notes                                                  |
| ------------------- | ---------------------------------- | ------- | ------------------------------------------------------ |
| `rate`              | `number` (0.1–10)                  | `1.0`   | speaking rate                                          |
| `pitch`             | `number` (0–2)                     | `1.0`   |                                                        |
| `volume`            | `number` (0–1)                     | `1.0`   |                                                        |
| `voice`             | `string \| null`                   | —       | exact `SpeechSynthesisVoice.name` or `voiceURI`        |
| `pickVoice`         | `(voices, lang) => voice \| undefined` | —   | custom voice selection, wins over the built-in match   |
| `maxSentenceLength` | `number`                           | `120`   | `speakAll` sentence cap before a new utterance starts |

`PronouncePair` — one button per language side by side (default 粵 + 普), so no
menu is needed to reach the second voice. Use it on every Chinese
pronounce surface (popup, dictionary, read-aloud). It takes every `PronounceButton` prop
except the language-selection ones, plus (defaults in `DEFAULT_PRONOUNCE_PAIR_OPTIONS`):

| option      | type                                  | default              | notes                                             |
| ----------- | ------------------------------------- | -------------------- | ------------------------------------------------- |
| `langs`     | `readonly SpeechLang[]`               | `["zh-HK", "zh-TW"]` | one button per entry, in this order               |
| `gap`       | `string` (CSS length)                 | `"0.35rem"`          | space between the buttons                         |
| `transform` | `(text, lang) => string`              | —                    | per-language rewrite before speaking (polyphones) |
| `readings`  | `{ [bcp47]: string }`                 | —                    | per-button reading shown above it (Jyutping/pinyin) |

```tsx
import { PronouncePair } from "@dawn-studio/pronounce";
<PronouncePair text="乾" locale="zht" readings={{ "zh-HK": "kin4", "zh-TW": "qián" }} />;
```

Language data tables are exported too: `DEFAULT_LANGS`, `DEFAULT_LANG_NAMES`
(18 languages × UI locale), `DEFAULT_LANG_BADGES`, `DEFAULT_LANG_COLORS`,
`FALLBACK_LANG_COLOR`.

## Drive speech yourself

```tsx
import { useSpeech, useVoices, resolveVoice } from "@dawn-studio/pronounce";

const { speak, speakAll, stop, isPlaying, currentLang, voices } = useSpeech({
  rate: 1.0,
  voice: "Samantha",                 // exact SpeechSynthesisVoice.name or voiceURI
  // or fully custom selection:
  // pickVoice: (voices, lang) => voices.find(v => v.lang.startsWith("en")),
});

speak("正官", "zh-HK");   // Cantonese
speak("hello", "en-US");  // any language tag
speakAll(longText, "ja-JP");
stop();

// build your own settings panel:
const voices = useVoices(); // reactive list, updates on voiceschanged
const v = resolveVoice(voices, "zh-HK", "Google 粵語（香港）");
```

`SpeechLang` is just `string` — pass any BCP-47 tag. Voice selection order:
custom `pickVoice` → explicit `voice` name/URI → exact lang match → base-language match
→ browser default for the utterance lang.
Mandarin is `zh-TW` (Taiwan voice, e.g. Mei-Jia / zh-TW-HsiaoChenNeural); with no Taiwan voice
on the device it falls back to a `zh-CN` voice, never to Cantonese.
Chinese variants never cross-fallback: `zh-TW`/`zh-CN` (Mandarin) and `zh-HK`/`yue-HK`
(Cantonese) only match within their own group — a missing Mandarin voice will NOT
silently speak Cantonese, it falls through to the browser default.

Helpers: `getLangLabel(tag, locale, custom?)`, `getLangBadge(tag, custom?)`,
`getLangColor(tag, custom?)`, `normalizeLangTag(tag)`,
`splitSpeechSentences(text, maxLen?)`, `speechText(markdown)` (strip formatting before speaking).

## Notes

- 0.9.0: the language menu has its own visible button when there are two or more `langs`; a single-language button no longer opens a one-item menu.
- 0.8.0 (breaking): the default Mandarin voice is `zh-TW` (was `zh-CN`); `ZH_CN` is replaced by `ZH_TW`. Pass `langs={["zh-HK","zh-CN"]}` to opt back into a mainland voice.
- SSR-safe: every `window.speechSynthesis` access is behind a runtime guard; the button renders `null` when unsupported.
- Rapid clicks cancel the previous utterance first, so it stays responsive.
- Touch: 550ms long-press also opens the language menu when there are two or more `langs` (non-passive listener, suppresses the native callout/menu).

## License

MIT — Dawn Studio.
