// 分享卡(/name /daily /hepan /qimen /fengshui 導出 PNG)、儲存圖片、打印 PDF。
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadLib } from "./helpers/loadRoute.mjs";

const { layoutShareCard, paintShareCard, shareCardTexts, SHARE_CARD_H, SHARE_CARD_W } = await loadLib("shareCard");
const { savePosterPng } = await loadLib("posterExport");
const { printReport } = await loadLib("exportPdf");

const row = (i) => ({ label: `項${i}`, value: `值${i}`, accent: i === 0 });
const card = (over = {}) => ({
  title: "姓名測分", heroName: "陳大文", heroValue: "67", heroUnit: "分", heroNote: "吉", rows: [0, 1, 2].map(row),
  disclaimer: "僅供參考", cta: "立即測", url: "fate.test/name", brand: "知命", ...over,
});
const texts = (m) => layoutShareCard(m).ops.filter((o) => o.t === "text");

const PALETTE = new Proxy({}, { get: (_, k) => `c-${String(k)}` });
/** 假 canvas:每字闊 = 字號。 */
function fakeCtx() {
  const drawn = [];
  const noop = () => {};
  const ctx = {
    drawn, font: "", fillStyle: "", save: noop, restore: noop, beginPath: noop, roundRect: noop, fill: noop, moveTo: noop, lineTo: noop, stroke: noop,
    scale: (x, y) => drawn.push(["scale", x, y]),
    measureText: (s) => ({ width: [...s].length * Number(/(\d+)px/.exec(ctx.font)[1]) }),
    fillText: (s) => drawn.push([s, ctx.fillStyle]),
  };
  return ctx;
}

test("shareCard:model 內每段文字都有畫到,空單位不畫", () => {
  for (const m of [card(), card({ heroValue: "宜嫁娶" }), card({ heroValue: "紫微", heroUnit: "" })]) {
    const drawn = texts(m).map((o) => o.text);
    for (const s of shareCardTexts(m)) assert.ok(drawn.includes(s), s);
  }
});

test("shareCard:重點行用 accent 色;文字版大字隨長度縮細", () => {
  const ops = texts(card());
  assert.equal(ops.find((o) => o.text === "值0").color, "accent");
  assert.equal(ops.find((o) => o.text === "值1").color, "label");
  const size = (v) => texts(card({ heroValue: v })).find((o) => o.text === v).size;
  assert.deepEqual(["吉日", "宜嫁娶", "紫微天府星", "紫微天府 · 七殺"].map(size), [150, 110, 88, 72]);
});

test("paintShareCard:超闊文字截斷加 …,短文字原樣,倍率傳入 canvas", () => {
  const ctx = fakeCtx();
  const long = "長".repeat(40);
  paintShareCard(ctx, layoutShareCard(card({ disclaimer: long })), PALETTE, "serif", 3);
  assert.deepEqual(ctx.drawn[0], ["scale", 3, 3]);
  const cut = ctx.drawn.find(([s]) => String(s).startsWith("長"))[0];
  assert.match(cut, /^長+…$/);
  assert.ok([...cut].length * 21 <= SHARE_CARD_W - 120);
  assert.ok(ctx.drawn.some(([s, c]) => s === "陳大文" && c === "c-label"));
});

// 各頁實際用法:/name 六行 + 數字;其餘四頁三行 + 文字版。
for (const [page, over] of [
  ["name(數字、六行)", { rows: [0, 1, 2, 3, 4, 5].map(row) }],
  ["daily / hepan / qimen / fengshui(文字、三行)", { heroValue: "宜嫁娶" }],
]) {
  test(`BUG shareCard ${page}:免責聲明應在畫布內,明細不應壓住 CTA`, { todo: "layoutShareCard 流水 y 無上限,明細/免責跌出 960 高畫布並壓住置底 CTA" }, () => {
    const m = card(over);
    const ops = texts(m);
    const at = (s) => ops.find((o) => o.text === s);
    const bottom = (o) => o.y + o.size;
    assert.ok(bottom(at(m.disclaimer)) <= SHARE_CARD_H, `免責 y=${at(m.disclaimer).y} 超出 ${SHARE_CARD_H}`);
    assert.ok(bottom(at(m.disclaimer)) <= at(m.cta).y, "免責壓住 CTA");
  });
}

const saved = Object.fromEntries(["window", "document", "navigator", "matchMedia", "alert"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
const stub = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
afterEach(() => {
  for (const [k, d] of Object.entries(saved)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
});

function device({ coarse, share }) {
  const log = [];
  stub("matchMedia", () => ({ matches: coarse }));
  stub("navigator", { canShare: () => true, share: async (d) => { log.push(`share:${d.files[0].name}`); if (share) throw share; } });
  stub("document", {
    body: { appendChild() {} },
    createElement: () => ({ click() { log.push(`download:${this.download}`); }, remove() {} }),
  });
  return log;
}
const named = (name) => Object.assign(new Error(name), { name });

test("savePosterPng:桌面下載;手機分享;用戶取消即止;分享失敗退回下載", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] }); // 10 秒後 revokeObjectURL,不必真等
  const run = async (opts) => {
    const log = device(opts);
    await savePosterPng(new Blob(["x"]), "a.png");
    return log;
  };
  assert.deepEqual(await run({ coarse: false }), ["download:a.png"]);
  assert.deepEqual(await run({ coarse: true }), ["share:a.png"]);
  assert.deepEqual(await run({ coarse: true, share: named("AbortError") }), ["share:a.png"]);
  assert.deepEqual(await run({ coarse: true, share: named("NotAllowedError") }), ["share:a.png", "download:a.png"]);
});

test("printReport:標題/副題/頁腳轉義,正文 HTML 原樣,只在載入後打印", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let html = "", prints = 0;
  const w = { document: { write: (s) => (html += s), close() {} }, focus() {}, print: () => prints++ };
  stub("window", { open: () => w });
  printReport("<img src=x>", "<p>正文</p>", "A&B", { lang: "zh-HK", foot: "<b>腳</b>" });
  assert.ok(html.includes("<h1>&lt;img src=x&gt;</h1>") && !html.includes("<img src=x>"));
  assert.ok(html.includes("A&amp;B") && html.includes("&lt;b&gt;腳") && html.includes("<p>正文</p>") && html.includes('lang="zh-HK"'));
  assert.equal(prints, 0);
  w.onload();
  assert.equal(prints, 1);
});

test("printReport:彈窗被攔 → 用當前語言提示,不拋錯", () => {
  const alerts = [];
  stub("window", { open: () => null });
  stub("alert", (s) => alerts.push(s));
  printReport("t", "x", undefined, { blocked: "請允許彈出視窗" });
  assert.deepEqual(alerts, ["請允許彈出視窗"]);
});
