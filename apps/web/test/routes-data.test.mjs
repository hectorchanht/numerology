// 確定性 API routes(chart / fortune/data / hour-candidates)+ models:真引擎、真 handler,零外網。
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { loadRoute, isolate, setCf, clearCf, fakeAi, memKv, post } from "./helpers/loadRoute.mjs";

const BIRTH = { year: 1990, month: 6, day: 15, hour: 14, gender: "男" };
const R = {};
before(async () => {
  isolate();
  for (const n of ["chart", "fortune/data", "hour-candidates", "models"]) R[n] = await loadRoute(n);
});

test("chart:回傳雙盤 + 運勢,四柱與引擎口徑一致", async () => {
  const res = await R.chart.POST(post(BIRTH));
  assert.equal(res.status, 200);
  const { chart, fortune } = await res.json();
  const p = chart.bazi.fourPillars;
  assert.equal(p.year.gan + p.year.zhi, "庚午");
  assert.equal(p.day.gan + p.day.zhi, "辛亥");
  assert.ok(chart.ziwei);
  assert.equal(fortune.bazi.dayMaster, "辛");
});

test("chart:農曆輸入換算後與等價公曆同盤", async () => {
  // 農曆 1990 年五月廿三 = 公曆 1990-06-15
  const lunar = await (await R.chart.POST(post({ ...BIRTH, month: 5, day: 23, calendar: "lunar" }))).json();
  const solar = await (await R.chart.POST(post(BIRTH))).json();
  assert.deepEqual(lunar.chart.bazi, solar.chart.bazi);
});

test("chart / fortune/data / hour-candidates:壞 JSON、壞性別、不存在的日期 → 400 JSON 錯誤", async () => {
  const wrap = { chart: (b) => b, "hour-candidates": (b) => b, "fortune/data": (input) => ({ input }) };
  for (const [name, w] of Object.entries(wrap)) {
    for (const body of ["{bad", w({ ...BIRTH, gender: "x" }), w({ ...BIRTH, month: 2, day: 30 })]) {
      const res = await R[name].POST(post(body));
      assert.equal(res.status, 400, `${name} ${JSON.stringify(body)}`);
      assert.ok((await res.json()).error);
    }
  }
});

test("hour-candidates:12 個時辰齊全且時柱互異", async () => {
  const { candidates } = await (await R["hour-candidates"].POST(post(BIRTH))).json();
  assert.equal(candidates.length, 12);
  assert.equal(new Set(candidates.map((c) => c.baziHour.ganZhi)).size, 12);
});

test("fortune/data:JSON 運勢含大運", async () => {
  const { fortune } = await (await R["fortune/data"].POST(post({ input: BIRTH }))).json();
  assert.ok(fortune.bazi.daYun.length > 0);
});

const models = (qs, headers) => R.models.GET(new Request(`http://t/api/models${qs}`, { headers }));

test("models:無參數列 provider 元信息,不洩 baseURL / key 欄位", async () => {
  const { providers } = await (await models("")).json();
  assert.equal(providers[0].name, "workers-ai");
  for (const p of providers) assert.deepEqual(Object.keys(p).sort(), ["group", "labelKey", "name", "needsKey", "signup"]);
});

test("models:未知 provider → 400;退役舊名 mac-mlx 正規化為 mac-llm 且 no-store", async () => {
  assert.equal((await models("?provider=nope")).status, 400);
  const res = await models("?provider=mac-mlx");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal((await res.json()).provider, "mac-llm");
});

test("models:用戶 key 只進上游 Authorization,絕不出現在響應", async () => {
  const real = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), auth: new Headers(init?.headers).get("authorization") });
    return Response.json({ data: [{ id: "llama-x" }] });
  };
  try {
    const res = await models("?provider=groq", { "X-AI-Key": "sk-secret-1" });
    const text = await res.text();
    assert.equal(res.status, 200);
    assert.match(text, /llama-x/);
    assert.equal(seen[0].auth, "Bearer sk-secret-1");
    assert.ok(!seen[0].url.includes("sk-secret-1"));
    assert.ok(!text.includes("sk-secret-1"));
  } finally {
    globalThis.fetch = real;
  }
});

test("models:Cloudflare Access service token 只送 Mac provider,不送其它上游", async () => {
  setCf({ ai: fakeAi(""), kv: memKv(), env: { AI_MAC_LLM_ACCESS_CLIENT_ID: "cid", AI_MAC_LLM_ACCESS_CLIENT_SECRET: "csec" } });
  const real = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push(new Headers(init?.headers).get("cf-access-client-secret"));
    return Response.json({ data: [{ id: "m1" }] });
  };
  try {
    const mac = await models("?provider=mac-llm");
    assert.ok(!(await mac.text()).includes("csec"));
    assert.ok(sent.length > 0 && sent.every((s) => s === "csec"));
    sent.length = 0;
    await models("?provider=groq", { "X-AI-Key": "k" });
    assert.ok(sent.length > 0 && sent.every((s) => s === null));
  } finally {
    globalThis.fetch = real;
    clearCf();
  }
});

test("models:自帶 baseUrl 收唔到 Access service token;傳內建端點照送", async () => {
  setCf({ ai: fakeAi(""), kv: memKv(), env: { AI_MAC_LLM_ACCESS_CLIENT_ID: "cid", AI_MAC_LLM_ACCESS_CLIENT_SECRET: "csec" } });
  const real = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push([String(url), new Headers(init?.headers).get("cf-access-client-secret")]);
    return Response.json({ data: [{ id: "m1" }] });
  };
  try {
    for (const p of ["mac-llm", "mac-mlx"]) await models(`?provider=${p}&baseUrl=${encodeURIComponent("https://evil.test/v1")}`);
    await models(`?provider=mac-llm&baseUrl=${encodeURIComponent("https://ollama.hectorchan.com/v1/")}`);
    assert.deepEqual(sent, [
      ["https://evil.test/v1/models", null],
      ["https://evil.test/v1/models", null],
      ["https://ollama.hectorchan.com/v1/models", "csec"],
    ]);
  } finally {
    globalThis.fetch = real;
    clearCf();
  }
});
