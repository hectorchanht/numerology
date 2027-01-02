import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STRINGS, DEFAULT_LOCALE, LOCALES, HTML_LANG, fmt, setLocale, uiText } from "../test-dist/i18n.js";
import { YIJING_STRINGS, yjT } from "../test-dist/yijingStrings.js";
import { PROVINCES, COUNTRIES, locName } from "../test-dist/locations.js";
import { allGlossary, findTermMatches, termText } from "../test-dist/highlightTerms.js";
import { lockScript, warmScriptFor } from "../test-dist/script.js";
import { claimText, getPack, interpText, loadPack } from "../test-dist/localePacks.js";

// —— 默認語言為繁體 ——
test("i18n:默认语言为 zht,五种语言齐备", () => {
  assert.equal(DEFAULT_LOCALE, "zht");
  assert.deepEqual([...LOCALES].sort(), ["en", "ja", "ko", "zhs", "zht"]);
});

// —— 字典完整性:三地 key 完全一致 ——
test("i18n:zht/zhs/en 的 key 集合完全一致", () => {
  const zhtKeys = Object.keys(STRINGS.zht).sort();
  for (const l of ["zhs", "en"]) {
    assert.deepEqual(Object.keys(STRINGS[l]).sort(), zhtKeys, `${l} 的 key 集合与 zht 不一致`);
  }
});

test("i18n:所有文案非空字符串", () => {
  for (const l of ["zht", "zhs", "en"]) {
    for (const [k, v] of Object.entries(STRINGS[l])) {
      assert.equal(typeof v, "string", `${l}.${k} 应为字符串`);
      assert.ok(v.length > 0, `${l}.${k} 不应为空`);
    }
  }
});

test("i18n:关键默认文案为繁体", () => {
  assert.equal(STRINGS.zht["form.title"], "輸入出生資料");
  assert.equal(STRINGS.zht["form.submit"], "排盤");
  assert.equal(STRINGS.zht["mode.known"], "我知道出生時辰");
  assert.equal(STRINGS.zhs["form.title"], "输入出生信息");
  assert.equal(STRINGS.en["form.title"], "Birth details");
});

// —— fmt 占位符 ——
test("i18n:fmt 填充 {name} 占位符,缺失保留原样", () => {
  assert.equal(fmt("已完成 {done}/{total} 节", { done: 2, total: 7 }), "已完成 2/7 节");
  assert.equal(fmt("a {x} b", {}), "a {x} b");
});

// —— setLocale 在 node 環境不拋錯(無 window) ——
test("i18n:setLocale 无浏览器环境不抛错", () => {
  assert.doesNotThrow(() => setLocale("en"));
  setLocale("zht");
});

test("i18n:report.retrySection 三語齊備", () => {
  assert.equal(STRINGS.zht["report.retrySection"], "重試本節");
  assert.equal(STRINGS.zhs["report.retrySection"], "重试本节");
  assert.equal(STRINGS.en["report.retrySection"], "Retry this section");
});

test("i18n:settings.filter.recommended 三语齐备", () => {
  assert.equal(STRINGS.zht["settings.filter.recommended"], "推薦");
  assert.equal(STRINGS.zhs["settings.filter.recommended"], "推荐");
  assert.equal(STRINGS.en["settings.filter.recommended"], "Recommended");
});

// —— 文風:zht 用通俗簡練的書面語,不含粵語口語字 ——
test("i18n:zht 文案不含粵語口語字", () => {
  const bad = Object.entries(STRINGS.zht).filter(([, v]) => /[嘅咗喺唔嚟佢啲睇撳冇揀㗎]|而家/.test(v));
  assert.deepEqual(bad, []);
});

// —— 日、韓語言包 ——
const OWN = { ja: /[\u3040-\u30ff\u4e00-\u9fff]/, ko: /[\uac00-\ud7a3]/ };
const WRONG = { ja: /[\uac00-\ud7a3]/, ko: /[\u3040-\u30ff]/ };
// 淨係呢啲可以成條英文:供應商 / 模型名,同瑪雅曆、Dasha 嘅專名
const NAMES = /^(settings\.(tab|m)\.|cycle\.(tzolkin|haab)$|cal\.rowDasha$)/;
const english = (k, v) => !NAMES.test(k) && /[A-Za-z]{3,}/.test(v.replace(/\{\w+\}/g, ""));
const tokens = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join(" ");

test("i18n:語言包未載入時用繁體,唔會空白", () => {
  assert.equal(getPack("ja"), undefined);
  assert.equal(uiText("form.submit", "ja"), "排盤");
});

for (const l of ["ja", "ko"]) {
  test(`i18n:${l} 語言包 key 與各來源完全一致`, async () => {
    await loadPack(l);
    const p = getPack(l);
    assert.deepEqual(Object.keys(p.ui).sort(), Object.keys(STRINGS.zht).sort());
    assert.deepEqual(Object.keys(p.yijing).sort(), Object.keys(YIJING_STRINGS).sort());
    for (const g of allGlossary()) assert.ok(p.glossary[g.term], `${l} 欠釋義:${g.term}`);
    for (const c of [...PROVINCES, ...COUNTRIES].flatMap((r) => [r.provinceHant ?? r.countryHant, ...r.cities.map((x) => x.nameHant)]))
      assert.ok(p.places[c], `${l} 欠地名:${c}`);
  });

  test(`i18n:${l} 無漏譯英文、無另一種語言、佔位符齊全`, async () => {
    await loadPack(l);
    const p = getPack(l);
    const src = { ...STRINGS.zht, ...Object.fromEntries(Object.entries(YIJING_STRINGS).map(([k, v]) => [k, v.zht])) };
    const bad = Object.entries({ ...p.ui, ...p.yijing }).filter(
      ([k, v]) => !v.trim() || (!OWN[l].test(v) && english(k, v)) || WRONG[l].test(v) || (tokens(v) !== tokens(src[k]) && tokens(v) !== tokens(STRINGS.en[k] ?? YIJING_STRINGS[k]?.en ?? "")),
    );
    assert.deepEqual(bad, []);
  });
}

test("i18n:ja / ko 真係行到畫面嗰條路(文案、易經、釋義、地名、命盤短詞)", async () => {
  await Promise.all([loadPack("ja"), loadPack("ko"), warmScriptFor("zh-Hant")]);
  assert.equal(uiText("form.gender", "ja"), "性別");
  assert.match(uiText("form.title", "ko"), /[가-힣]/);
  assert.match(yjT("nav.yijing", "ko"), /[가-힣]/);
  assert.match(termText(allGlossary().find((g) => g.term === "食神"), "ko"), /[가-힣]/);
  assert.equal(locName("ja", "纽约", "紐約"), "ニューヨーク");
  assert.equal(locName("ko", "纽约", "紐約"), "뉴욕");
  assert.equal(lockScript("劫财", "ko"), "겁재");
  assert.equal(lockScript("命宫", "ja"), "命宮");
  // 查唔到嘅整句(古籍原文)原樣出繁體,唔會拆到半中半韓
  assert.equal(lockScript("元亨利貞,君子以自強不息", "ko", "zh-Hant"), "元亨利貞,君子以自強不息");
  assert.equal(lockScript("得令:月支 午 本氣 丁(火)屬官殺", "ko", "zh-Hant"), "得令:月支 午 本氣 丁(火)屬官殺");
  // 引擎數據:農曆、起運、短詞組合都要齊譯
  assert.equal(lockScript("一九九〇年閏五月廿三", "ko", "zh-Hant"), "1990년 윤5월 23일");
  assert.equal(lockScript("一九九〇年臘月初十", "ja", "zh-Hant"), "1990年12月10日");
  assert.equal(lockScript("7年4月20天后起运", "ko"), "생후 7년 4개월 20일");
  assert.equal(lockScript("空亡寅卯", "ko"), "공망 寅卯");
});

test("i18n:head 嘅 Dawn 語言載體同首幀 script 認得每種語言", () => {
  const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.deepEqual(/data-langs="([^"]+)"/.exec(layout)[1].split(",").sort(), [...LOCALES].sort());
  for (const l of LOCALES) if (l !== DEFAULT_LOCALE) assert.ok(layout.includes(`l==="${l}"`), l);
  for (const l of LOCALES) assert.ok(HTML_LANG[l], l);
});

// 十神陰陽:釋義同引擎一致(2027-01-02 前 食神 / 傷官 寫反咗)
test("術語:食神同陰陽、傷官異陰陽,五種語言都啱", async () => {
  await Promise.all([loadPack("ja"), loadPack("ko")]);
  const g = (t) => allGlossary().find((x) => x.term === t);
  assert.match(g("食神").zht, /陰陽相同/);
  assert.match(g("傷官").zht, /陰陽相異/);
  assert.match(g("食神").en, /same polarity/);
  assert.match(g("傷官").en, /opposite polarity/);
  assert.match(termText(g("食神"), "ja"), /陰陽が同じ/);
  assert.match(termText(g("傷官"), "ja"), /陰陽が(異な|違)/);
  assert.match(termText(g("食神"), "ko"), /음양이 같/);
  assert.match(termText(g("傷官"), "ko"), /음양이 다/);
});

test("術語:日文普通詞入面嘅單字唔當術語(場合、障害),獨立出現先當", () => {
  const hits = (x) => findTermMatches(x).map((m) => m.term);
  assert.deepEqual(hits("その場合は障害に注意します。"), []);
  assert.deepEqual(hits("これは「合」です。"), ["合"]);
  assert.ok(hits("三合與六合").length > 0);
});

test("i18n:科學論點同六十四卦解讀,ja / ko 條條都有譯文,唔會跌返英文或中文", async () => {
  const { SCIENCE_NOTES, allHexagrams } = await import("@numerology/knowledge");
  await Promise.all([loadPack("ja"), loadPack("ko")]);
  const FIELDS = ["coreMeaning", "career", "love", "wealth", "health", "advice"];
  const OWN_RE = { ja: /[\u3040-\u30ff]/, ko: /[\uac00-\ud7a3]/ };
  const OTHER = { ja: /[\uac00-\ud7a3]|\{|[A-Za-z]{2}/, ko: /[\u3040-\u30ff\u4e00-\u9fff]|\{|[A-Za-z]{2}/ };
  for (const l of ["ja", "ko"]) {
    const bad = [];
    for (const h of allHexagrams())
      for (const f of FIELDS) {
        const v = interpText(h, f, l);
        if (!OWN_RE[l].test(v) || OTHER[l].test(v)) bad.push(`${h.number} ${f}: ${v}`);
      }
    for (const n of SCIENCE_NOTES) {
      const v = claimText(n, l);
      if (!OWN_RE[l].test(v) || OTHER[l].test(v)) bad.push(`${n.id}: ${v}`);
    }
    assert.deepEqual(bad, [], l);
    assert.equal(Object.keys(getPack(l).science).length, SCIENCE_NOTES.length, `${l} 有多餘論點`);
    assert.equal(new Set(allHexagrams().map((h) => interpText(h, "coreMeaning", l))).size, 64, `${l} 核心有重複`);
  }
  const [qian] = allHexagrams();
  assert.ok(interpText(qian, "career", "ja").includes(interpText(qian, "coreMeaning", "ja")));
  assert.equal(interpText(qian, "career", "en"), qian.en.career);
  assert.equal(interpText(qian, "career", "zhs"), qian.zhs.career);
});
