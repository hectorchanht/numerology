// 頁面與命盤卡片的 SSR 冒煙測試:真引擎數據 + 三語言,逐個 renderToStaticMarkup。
// 捉:import / hook 錯誤、欄位改名後畫出 undefined / NaN、漏出 i18n key。effect 與點擊不在此測。
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeFortune, castChart, castQimen } from "@numerology/engine";
import { loadFile, loadLib } from "./helpers/loadRoute.mjs";

const require = createRequire(import.meta.url);
const React = require("react");
// SSR 用 server snapshot(永遠 zht、字典未熱)。clientSnapshot 開啟時改讀 client snapshot,才驗到 zhs / en 與字形鎖。
const realStore = React.useSyncExternalStore;
let clientSnapshot = false;
React.useSyncExternalStore = (sub, get, server) => realStore(sub, get, clientSnapshot ? get : server);
const { renderToStaticMarkup } = require("react-dom/server");

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const h = React.createElement;
/** 1986 年 7 月:中國夏令時 + 有經度校正,順帶蓋到相關提示。 */
const BIRTHS = [
  { year: 1990, month: 6, day: 15, hour: 14, gender: "男" },
  { year: 1986, month: 7, day: 1, hour: 23, minute: 30, gender: "女", longitude: 114.17, latitude: 22.3 },
];
const CASES = BIRTHS.map((input) => ({ input, chart: castChart(input), fortune: analyzeFortune(input, { yearsBack: 5, yearsAhead: 8 }) }));

/** 只看用戶見到的文字與可讀屬性。 */
const visible = (html) =>
  html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ").replace(/\b(?:class|style|d|id|href|src|data-[\w-]+)="[^"]*"/g, "");
let KEYS;
function check(html, where) {
  const text = visible(html);
  assert.ok(text.replace(/<[^>]*>/g, "").trim().length > 0, `${where} 空白`);
  const bad = /.{0,40}(?:\bundefined\b|\bNaN\b|\[object Object\]|\{\w+\}).{0,40}/.exec(text);
  assert.equal(bad?.[0], undefined, `${where} 畫出壞值`);
  const leaked = (text.match(/[a-z]\w*(?:\.\w+)+/gi) ?? []).filter((k) => KEYS.has(k));
  assert.deepEqual(leaked, [], `${where} 漏出 i18n key`);
}

let i18n, packs;
before(async () => {
  i18n = await loadLib("i18n");
  packs = await loadLib("localePacks");
  const { YIJING_STRINGS } = await loadLib("yijingStrings");
  KEYS = new Set([...Object.keys(i18n.STRINGS.zht), ...Object.keys(YIJING_STRINGS)]);
  const script = await loadLib("script");
  await Promise.all(["zh-Hant", "zh-Hans"].map((s) => script.warmScriptFor(s)));
});

const PAGES = readdirSync(join(WEB, "app"), { recursive: true }).filter((f) => /(^|\/)page\.tsx$/.test(f)).map((f) => `app/${f}`).sort();
test("每一頁都渲染得到,有內容、無壞值", async (t) => {
  assert.ok(PAGES.length >= 17, `只找到 ${PAGES.length} 頁`);
  for (const file of PAGES) {
    await t.test(file, async () => {
      const mod = await loadFile(file);
      const lessons = file.includes("[lesson]") ? mod.generateStaticParams() : [{}];
      for (const params of lessons) {
        const route = `/${file.replace(/^app\/|\/?page\.tsx$/g, "").replace("[lesson]", params.lesson)}`;
        globalThis.__testNav = { path: route };
        check(renderToStaticMarkup(h(mod.default, { params, searchParams: {} })), route);
      }
    });
  }
});

/** 按真運勢數據寫出合規的 AI 正文(標題清單 + 三標記)。 */
const BODY = "【定性】**順勢**之年。\n【分析】正官得用,宜穩。\n【依據】正官透干。\n";
const dayunMd = (f) => f.bazi.daYun.map((d) => `### ${d.ganZhi}運（${d.startAge}–${d.endAge}歲／${d.startYear}–${d.endYear}年）\n${BODY}`).join("\n");
const yearsMd = (f) => f.bazi.liuNian.map((y) => `### ${y.year}年（${y.ganZhi}，${y.age}歲）\n${BODY}`).join("\n");
const RHYTHM = "- 2027年：轉折。\n- 2030年：收成。\n";
const { qimenActionCard } = await loadLib("cycle");
const qimen = castQimen({ year: 2026, month: 12, day: 29, hour: 10, minute: 0 });
const CARDS = [
  ["BaziTable", ({ chart }) => ({ bazi: chart.bazi })],
  ["BaziDetail", ({ chart }) => ({ bazi: chart.bazi })],
  ["ZiweiBoard", ({ chart, input }) => ({ ziwei: chart.ziwei, input })],
  ["Charts:WuxingChart", ({ chart }) => ({ chart })],
  ["Charts:ChartSummary", ({ chart }) => ({ chart })],
  ["CrossSystemCard", ({ chart }) => ({ chart })],
  ["CycleCard", ({ chart }) => ({ chart })],
  ["CycleCards:LifeTrend", ({ chart }) => ({ chart })],
  ["LoreCard", ({ chart }) => ({ chart })],
  ["CalendarCard", ({ chart }) => ({ chart })],
  ["FortuneTimeline", ({ chart }) => ({ chart, visible: true })],
  ["FortuneSections:FortuneDayun", ({ fortune }) => ({ md: dayunMd(fortune), fortune, lens: "both" })],
  ["FortuneSections:FortuneYears", ({ fortune }) => ({ md: yearsMd(fortune), fortune, lens: "both", past: false })],
  ["FortuneSections:FortuneMonths", ({ fortune }) => ({ fortune })],
  ["FortuneSections:FortuneRhythm", () => ({ md: RHYTHM })],
  ["SectionBody:SectionBodyView", () => ({ md: `<think>思考</think>## 性格\n${BODY}` })],
  ["CycleCards:ActionCard", () => ({ card: qimenActionCard(qimen.palaces, { wuBuYuShi: false, xunKong: qimen.xunKong }) })],
  ...["personality", "career", "wealth", "relationship", "health", "luck", "crosssystem"].map((segKey) => [`SectionBasis:SectionBasis:${segKey}`, ({ chart }) => ({ chart, segKey })]),
  ["ChatPanel", ({ input }) => ({ input })],
];
for (const locale of ["zht", "zhs", "en", "ja", "ko"]) {
  test(`命盤卡片以真引擎數據渲染:${locale}`, async (t) => {
    await packs.loadPack(locale);
    i18n.setLocale(locale);
    clientSnapshot = true;
    try {
      for (const [id, props] of CARDS) {
        await t.test(id, async () => {
          const [file, name = file] = id.split(":");
          const mod = await loadFile(`components/${file}.tsx`);
          for (const c of CASES) {
            const html = renderToStaticMarkup(h(mod[name], props(c)));
            check(html, `${id} ${c.input.year}`);
            if (process.env.DUMP) (await import("node:fs")).appendFileSync(process.env.DUMP, `${locale}\t${id}\t${visible(html).replace(/<[^>]*>/g, "\u0001")}\n`);
          }
        });
      }
    } finally {
      clientSnapshot = false;
      i18n.setLocale("zht");
    }
  });
}
