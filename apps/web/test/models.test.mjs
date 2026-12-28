import { test } from "node:test";
import assert from "node:assert/strict";
import { DEAD_MODELS_KV_KEY } from "@numerology/ai";
import { fetchProviderModels } from "../test-dist/models.js";
import { requestModels, pickerModels, hasModel } from "../test-dist/modelsClient.js";
import { PROVIDER_META, FILTER_LABEL_KEYS } from "../test-dist/providerMeta.js";

function stubFetch(handler) {
  return async (url, init) => handler(url, init);
}
const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status });
const ids = (r) => r.models.map((m) => m.id);
const catalog = (...names) => ({ models: names.map((name) => ({ name, task: { name: "Text Generation" }, properties: [] })) });

// —— conv-697:列表跟 provider 走,不改 code ——
test("models:provider 上架/下架模型,揀單即時反映(workers-ai 與 key provider)", async () => {
  const see = async (provider, body) => pickerModels((await fetchProviderModels(provider, { key: "k", fetchImpl: stubFetch(async () => jsonResponse(200, body)) })).models, provider, "").map((m) => m.id);
  assert.deepEqual(await see("workers-ai", catalog("@cf/a/old", "@cf/a/stay")), ["@cf/a/old", "@cf/a/stay"]);
  assert.deepEqual(await see("workers-ai", catalog("@cf/a/stay", "@cf/a/new")), ["@cf/a/stay", "@cf/a/new"]);
  assert.deepEqual(await see("anthropic", { data: [{ id: "claude-next" }] }), ["claude-next"]);
});

test("models:查詢失敗 → provider 原話去到畫面,冇內建名單頂替,key 不外洩", async () => {
  const upstream = stubFetch(async () => jsonResponse(429, { error: { message: "Quota for sk-secret is used up" } }));
  const r = await fetchProviderModels("groq", { key: "sk-secret", fetchImpl: upstream });
  assert.deepEqual(r, { provider: "groq", models: [], error: "Quota for [key] is used up (HTTP 429)" });
  const shown = await requestModels("groq", "sk-secret", stubFetch(async (url, init) => {
    assert.equal(init.headers["X-AI-Key"], "sk-secret");
    assert.ok(!url.includes("sk-secret"));
    return jsonResponse(424, r);
  }));
  assert.deepEqual(shown, { models: [], error: "Quota for [key] is used up (HTTP 429)", needsKey: false });
  const net = await requestModels("groq", "", stubFetch(async () => { throw new Error("Failed to fetch"); }));
  assert.equal(net.error, "Failed to fetch");
  const page = await requestModels("groq", "", stubFetch(async () => new Response("<html>", { status: 502 })));
  assert.equal(page.error, "HTTP 502");
});

test("models:每個選單 provider(custom 除外)都有地方查列表", async () => {
  for (const p of PROVIDER_META.filter((x) => x.name !== "custom")) {
    let asked = "";
    const body = p.name === "workers-ai" ? catalog("@cf/a/m") : { data: [{ id: "m" }] };
    const r = await fetchProviderModels(p.name, { key: "k", fetchImpl: stubFetch(async (u) => { asked = u; return jsonResponse(200, body); }) });
    assert.match(asked, /^https:/, p.name);
    assert.equal(r.models.length, 1, `${p.name}: ${r.error}`);
  }
});

test("models:揀單推薦置頂;正在用而列表冇嘅模型補在最前", () => {
  const live = [{ id: "a" }, { id: "models/gemini-3.8-flash" }];
  assert.deepEqual(pickerModels(live, "gemini", "").map((m) => m.id), ["models/gemini-3.8-flash", "a"]);
  assert.deepEqual(pickerModels(live, "gemini", "mine").map((m) => m.id), ["mine", "models/gemini-3.8-flash", "a"]);
  assert.deepEqual(pickerModels(live, "gemini", "gemini-3.8-flash").length, 2);
  assert.equal(hasModel(live, "gemini-3.8-flash"), true);
});

test("models:請求方 baseUrl 照用;anthropic / workers-ai 只去官方端點", async () => {
  const urls = [];
  const fetchImpl = stubFetch(async (u) => { urls.push(u); return jsonResponse(200, { data: [{ id: "m" }] }); });
  for (const p of ["groq", "anthropic", "workers-ai"]) await fetchProviderModels(p, { baseUrl: "https://x.test/v1/", fetchImpl });
  assert.equal(urls[0], "https://x.test/v1/models");
  assert.ok(urls.slice(1).every((u) => !u.includes("x.test")), urls.join());
});

test("models:401 标记 needsKey;Mac 被 Access 擋(403)唔係要 key", async () => {
  const deny = (s) => ({ fetchImpl: stubFetch(async () => jsonResponse(s, { error: "nope" })) });
  assert.deepEqual(await fetchProviderModels("glm", deny(401)), { provider: "glm", models: [], error: "nope (HTTP 401)", needsKey: true });
  assert.equal((await fetchProviderModels("gemini", deny(404))).needsKey, true, "冇 key:Gemini 回 404 都係要 key");
  assert.equal((await fetchProviderModels("gemini", { key: "k", ...deny(404) })).needsKey, undefined);
  assert.deepEqual(await fetchProviderModels("mac-llm", deny(403)), { provider: "mac-llm", models: [], error: "nope (HTTP 403)" });
});

test("models:mac-mlx 退役旧名当 mac-llm;只拉 Ollama 端点;離線回真實原因", async () => {
  const up = stubFetch(async (u) => { assert.equal(u, "https://ollama.hectorchan.com/v1/models"); return jsonResponse(200, { data: [{ id: "qwen3:8b" }] }); });
  assert.deepEqual(await fetchProviderModels("mac-mlx", { fetchImpl: up }), { provider: "mac-llm", models: [{ id: "qwen3:8b" }] });
  const down = await fetchProviderModels("mac-llm", { fetchImpl: stubFetch(async () => { throw new Error("ollama down"); }) });
  assert.equal(down.error, "ollama down");
});

test("models:openrouter 标记 free 模型", async () => {
  const fetchImpl = stubFetch(async () => jsonResponse(200, { data: [
    { id: "a:free", pricing: { prompt: "0" } }, { id: "b:paid", pricing: { prompt: "0.1" } },
  ] }));
  assert.deepEqual((await fetchProviderModels("openrouter", { fetchImpl })).models, [{ id: "a:free", free: true }, { id: "b:paid" }]);
});

// —— providerMeta:分組 ——
test("models:PROVIDER_META 分组与 ai 包一致(workers-ai 首位)", () => {
  assert.equal(PROVIDER_META[0].name, "workers-ai");
  const groups = Object.fromEntries(PROVIDER_META.map((p) => [p.name, p.group]));
  assert.equal(groups["workers-ai"], "nokey");
  assert.equal(groups["mac-llm"], "nokey");
  assert.equal(groups["openrouter"], "freekey");
  assert.equal(groups["custom"], "paid");
  assert.deepEqual(Object.keys(FILTER_LABEL_KEYS).sort(), ["all", "free", "nokey", "paid", "recommended"]);
});

// —— 動態下架:KV 登記的模型在 live 列表中被濾走 ——
test("models:KV 动态登记 + hardcode seed 在 live 列表中取并集过滤", async () => {
  const kv = {
    store: new Map([[DEAD_MODELS_KV_KEY, JSON.stringify({ gemini: { "gemini-9.9-dead": Date.now() } })]]),
    get: async function (k) { return this.store.get(k) ?? null; },
  };
  const fetchImpl = stubFetch(async () =>
    jsonResponse(200, {
      data: [
        { id: "models/gemini-9.9-dead" },
        { id: "models/gemini-2.5-flash" },
        { id: "models/gemini-3.8-flash" },
      ],
    }),
  );
  const r = await fetchProviderModels("gemini", { fetchImpl, kv });
  assert.deepEqual(r.models.map((m) => m.id), ["models/gemini-3.8-flash"]);
});

// —— accessHeaders 合併進模型列表請求頭 ——
test("models:accessHeaders 合并进 /models 请求头", async () => {
  let gotHeaders = null;
  const fetchImpl = stubFetch(async (url, init) => {
    gotHeaders = init?.headers ?? {};
    return jsonResponse(200, { data: [{ id: "m1" }] });
  });
  const r = await fetchProviderModels("mac-llm", {
    fetchImpl,
    accessHeaders: { "CF-Access-Client-Id": "id-x", "CF-Access-Client-Secret": "sec-x" },
  });
  assert.equal(gotHeaders["CF-Access-Client-Id"], "id-x");
  assert.equal(gotHeaders["CF-Access-Client-Secret"], "sec-x");
});
