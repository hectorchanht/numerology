// public/sw.js:離線自癒與「/api/ 永不入 SW」。用 vm 跑真檔案,假 caches / fetch。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const ORIGIN = "https://numerology.dawnstudio.app";
const tick = () => new Promise((r) => setTimeout(r, 0));

/** net:path → 回應內容 | Error;可中途改。 */
function boot(net = {}, seed = {}) {
  const stores = new Map(Object.entries(seed).map(([n, o]) => [n, new Map(Object.entries(o))]));
  const on = {}, log = [];
  const key = (r) => (typeof r === "string" ? r : new URL(r.url).pathname);
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (n) => stores.delete(n),
    open: async (n) => {
      if (!stores.has(n)) stores.set(n, new Map());
      return { put: async (r, res) => void stores.get(n).set(key(r), await res.text()) };
    },
    match: async (r) => {
      for (const s of stores.values()) if (s.has(key(r))) return new Response(s.get(key(r)));
    },
  };
  const self = {
    location: { origin: ORIGIN }, addEventListener: (t, f) => (on[t] = f),
    skipWaiting: () => log.push("skipWaiting"), clients: { claim: () => log.push("claim") },
  };
  const fetch = async (r) => {
    const v = net[key(r)];
    log.push(`net:${key(r)}`);
    if (v === undefined || v instanceof Error) throw v ?? new TypeError("Failed to fetch");
    return typeof v === "string" ? new Response(v) : new Response(v.body, { status: v.status });
  };
  vm.runInNewContext(SRC, { self, caches, fetch, URL, Promise });
  return {
    net, log, stores,
    async lifecycle(type) {
      let p;
      on[type]({ waitUntil: (x) => (p = x) });
      await p;
    },
    /** undefined = SW 不插手,交回瀏覽器。 */
    async request(path, { mode = "no-cors", method = "GET", origin = ORIGIN } = {}) {
      let p;
      on.fetch({ request: { url: origin + path, method, mode }, respondWith: (x) => (p = x) });
      if (!p) return undefined;
      const text = await (await p).text();
      await tick();
      return text;
    },
  };
}

test("sw:/api/、非 GET、跨域一律不插手(AI 串流與即時數據不可緩存)", async () => {
  const sw = boot({ "/api/chart": "x", "/a.js": "x" });
  assert.equal(await sw.request("/api/chart"), undefined);
  assert.equal(await sw.request("/api/models", { mode: "navigate" }), undefined);
  assert.equal(await sw.request("/a.js", { method: "POST" }), undefined);
  assert.equal(await sw.request("/a.js", { origin: "https://us.i.posthog.com" }), undefined);
  assert.deepEqual([sw.log, sw.stores.size], [[], 0]);
});

test("sw:導航 network-first —— 有網必取新版;斷網回上次版本;未去過的頁回首頁", async () => {
  const sw = boot({ "/": "home", "/qimen": "v1" });
  const nav = (p) => sw.request(p, { mode: "navigate" });
  await nav("/");
  assert.equal(await nav("/qimen"), "v1");
  sw.net["/qimen"] = "v2";
  assert.equal(await nav("/qimen"), "v2", "部署後不可卡在舊頁");
  for (const k of Object.keys(sw.net)) delete sw.net[k];
  assert.equal(await nav("/qimen"), "v2");
  assert.equal(await nav("/daily"), "home");
});

test("sw:靜態資產先回緩存、背後更新;斷網仍有舊檔", async () => {
  const sw = boot({ "/logo.png": "v1" });
  assert.equal(await sw.request("/logo.png"), "v1");
  sw.net["/logo.png"] = "v2";
  assert.equal(await sw.request("/logo.png"), "v1");
  assert.equal(await sw.request("/logo.png"), "v2");
  delete sw.net["/logo.png"];
  assert.equal(await sw.request("/logo.png"), "v2");
});

test("sw:錯誤回應不入緩存,不會覆蓋好的版本", async () => {
  const sw = boot({ "/": "home", "/a.js": { status: 404, body: "gone" } });
  await sw.request("/", { mode: "navigate" });
  sw.net["/"] = { status: 500, body: "boom" };
  assert.equal(await sw.request("/", { mode: "navigate" }), "boom");
  await sw.request("/a.js");
  delete sw.net["/"];
  assert.equal(await sw.request("/", { mode: "navigate" }), "home");
  assert.deepEqual([...sw.stores.values()].flatMap((s) => [...s.keys()]), ["/"]);
});

test("sw:啟用時清走舊版本緩存並立即接管", async () => {
  const sw = boot({}, { "numerology-v0": { "/": "old" }, "numerology-v1": { "/": "now" } });
  await sw.lifecycle("activate");
  assert.deepEqual([...sw.stores.keys()], ["numerology-v1"]);
  assert.deepEqual(sw.log, ["claim"]);
});
