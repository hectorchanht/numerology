// public/dawn-analytics.js 私隱護欄:本站實際派發的這一份檔案要守住(正本測試在 dawn-analytics repo)。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../public/dawn-analytics.js", import.meta.url), "utf8");

function boot({ store = {}, dnt } = {}) {
  const ls = new Map(Object.entries(store)), on = {}, sent = [];
  const add = (t, f) => (on[t] = f);
  const window = {
    innerWidth: 390, addEventListener: add,
    localStorage: { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, v), removeItem: (k) => ls.delete(k) },
  };
  vm.runInNewContext(SRC, {
    window, crypto, URL, Error, setInterval: () => 1, clearInterval() {},
    location: { href: "https://fate.test/name?s=陳&n=大文", origin: "https://fate.test", pathname: "/name" },
    navigator: { doNotTrack: dnt, sendBeacon: () => false },
    document: { documentElement: { lang: "zh-Hant" }, addEventListener() {} },
    fetch: async (url, init) => void sent.push(...JSON.parse(init.body).batch),
  });
  return { DA: window.DA, ls, on, sent };
}
const GAME = { game: "numerology", type: "app", version: "t" };

test("analytics:每件事件都抹 IP、不建個人檔,呼叫方的 $ 欄一律丟棄", () => {
  const { DA, sent } = boot();
  DA.init(GAME);
  DA.track("pageview", { page: "/", $ip: "1.2.3.4", $set: { email: "a@b.c" } });
  DA.flush();
  assert.ok(sent.length >= 2);
  for (const { properties: p } of sent) {
    assert.deepEqual([p.$ip, p.$geoip_disable, p.$process_person_profile, p.$set], ["0.0.0.0", true, false, undefined]);
  }
});

test("analytics:Do-Not-Track 或已退出 → 零請求、不產生 ID", () => {
  for (const opt of [{ dnt: "1" }, { store: { "dawn-analytics-off": "1" } }]) {
    const { DA, ls, on, sent } = boot(opt);
    DA.init(GAME);
    DA.track("pageview", {});
    DA.flush();
    assert.deepEqual([sent, ls.has("dawn-anon-id"), Object.keys(on)], [[], false, []]);
  }
});

test("analytics:中途退出 → 刪 ID,之後不再發", () => {
  const { DA, ls, sent } = boot();
  DA.init(GAME);
  DA.setOptOut(true);
  const n = sent.length;
  DA.track("x", {});
  DA.flush();
  assert.deepEqual([sent.length, ls.has("dawn-anon-id"), ls.get("dawn-analytics-off")], [n, false, "1"]);
});

test("analytics:錯誤上報會抹走引號內文、電郵、長數字與網址 query;同一錯誤只報一次", () => {
  const { DA, on, sent } = boot();
  DA.init(GAME);
  const e = { message: "x", error: new Error('bad "陳大文" a@b.com 19900615 https://x.test/p?token=z'), filename: "https://fate.test/a.js?v=1", lineno: 1, colno: 2 };
  on.error(e);
  on.error(e);
  const errors = sent.filter((x) => x.event === "error");
  assert.equal(errors.length, 1);
  assert.doesNotMatch(JSON.stringify(errors), /陳|大文|a@b|19900615|token/);
  assert.deepEqual([errors[0].properties.source, errors[0].properties.page_path], ["/a.js", "/name"]);
});
