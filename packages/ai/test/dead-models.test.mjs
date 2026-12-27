import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

// —— 動態下架登記:404 即寫入 KV,列表拉取時濾走,30 天后過期復活。

function memKV() {
  const store = new Map();
  return {
    store,
    get: async (k) => (store.has(k) ? store.get(k) : null),
    put: async (k, v) => store.set(k, v),
  };
}

test("deadModels:登记/读取/归一化(models/ 前缀)/TTL 过期", async () => {
  const { recordDeadModel, readDeadModels, deadModelIds, DEAD_MODELS_KV_KEY } = await import(
    "../dist/deadModels.js"
  );
  const kv = memKV();
  await recordDeadModel(kv, "gemini", "models/gemini-2.5-flash");
  await recordDeadModel(kv, "openrouter", "dead/model:free");
  const map = await readDeadModels(kv);
  assert.equal(typeof map.gemini["gemini-2.5-flash"], "number");
  assert.equal(map.openrouter["dead/model:free"] > 0, true);
  assert.equal(kv.store.has(DEAD_MODELS_KV_KEY), true);
  // 未過期 → 在集合裡;31 天后 → 過期復活。
  assert.equal(deadModelIds(map, "gemini").has("gemini-2.5-flash"), true);
  assert.equal(deadModelIds(map, "gemini", Date.now() + 31 * 24 * 60 * 60 * 1000).size, 0);
  // 無效 kv 絕不拋錯。
  await recordDeadModel(null, "gemini", "x");
  await recordDeadModel({}, "gemini", "x");
  assert.deepEqual(await readDeadModels(null), {});
});

test("deadModels:內建端點 404 → 登記(顯式拋錯 / 默認回落);請求方自帶端點 404 → 一律不登記", async () => {
  const { DEAD_MODELS_KV_KEY } = await import("../dist/deadModels.js");
  const DEAD = "dead-model-x";
  const LIVE = "live-model-y";
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      if (req.url.endsWith("/models")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ data: [{ id: LIVE }] }));
        return;
      }
      const parsed = JSON.parse(body || "{}");
      if (parsed.model === DEAD || parsed.model === "google/gemma-4-26b-a4b-it:free") {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: `The model ${parsed.model} does not exist`, code: 404 } }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: "ok" } }], usage: {} }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  // openrouter 的內建端點可用 env 覆蓋,但只在 provider.js 載入時讀一次 → 先設 env 再 import。
  const builtIn = `http://127.0.0.1:${port}`;
  const caller = `${builtIn}/caller`;
  process.env.OPENROUTER_BASE_URL = builtIn;
  const { chatComplete, chatStream } = await import("../dist/provider.js");
  const req = { kind: "chat", maxTokens: 10, system: [], messages: [{ role: "user", content: "hi" }] };
  const modes = {
    complete: (o) => chatComplete(req, o),
    stream: (o) => chatStream(req, o).finalMessage(),
  };
  try {
    for (const [mode, run] of Object.entries(modes)) {
      const kv = memKV();
      const base = { provider: "openrouter", apiKey: "t", aiBinding: { kv } };
      await assert.rejects(run({ ...base, baseURL: caller, model: DEAD }), /does not exist/);
      await run({ ...base, baseURL: caller }); // 默認模型 404 → 回落成功
      assert.equal(kv.store.size, 0, `${mode}:自帶端點不可替全站下架模型`);
      await assert.rejects(run({ ...base, baseURL: `${builtIn}/`, model: DEAD }), /does not exist/);
      const map = JSON.parse(kv.store.get(DEAD_MODELS_KV_KEY));
      assert.equal(typeof map.openrouter[DEAD], "number", `${mode}:內建端點照登記`);
    }
    // 顯式指定 → 拋錯且登記。
    const kv1 = memKV();
    await assert.rejects(
      chatComplete(req, { provider: "openrouter", apiKey: "t", model: DEAD, aiBinding: { kv: kv1 } }),
      /does not exist/,
    );
    const m1 = JSON.parse(kv1.store.get(DEAD_MODELS_KV_KEY));
    assert.equal(typeof m1.openrouter[DEAD], "number");
    // 默認模型下架(非顯式) → 回落成功且登記:用 openrouter 自身默認模型作 dead。
    const kv2 = memKV();
    const res = await chatComplete(req, { provider: "openrouter", apiKey: "t", aiBinding: { kv: kv2 } });
    assert.equal(res.text, "ok");
    const m2 = JSON.parse(kv2.store.get(DEAD_MODELS_KV_KEY));
    assert.equal(typeof m2.openrouter["google/gemma-4-26b-a4b-it:free"], "number");
  } finally {
    server.close();
  }
});
