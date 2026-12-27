// AI 路由共用測試:KV 緩存、$2 預算守衛、首 token 前失敗。fake Workers AI binding,零花費。
// 每條重路由獨立一個測試檔(node --test 按檔並行;單次 prompt 組裝約 1s CPU)。
import { test, before, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { loadRoute, isolate, setCf, fakeAi, memKv, post } from "./loadRoute.mjs";
import { BUDGET_NEURONS, budgetMonthKey } from "@numerology/ai";

export const BIRTH = { year: 1990, month: 6, day: 15, hour: 14, gender: "男" };
export const LINES = [9, 7, 7, 7, 7, 7]; // 乾 → 姤
export const TEXT = "結論先行。這是測試回答。";

/** 當前測試的 fake 環境;每個 test 前重置。 */
export const env = { ai: null, kv: null, cf: null };
const R = {};
export const call = (name, body) => R[name].POST(post(body));
export function use(ai, seed) {
  env.ai = typeof ai?.run === "function" ? ai : fakeAi(ai);
  env.kv = memKv(seed);
  env.cf = setCf({ ai: env.ai, kv: env.kv });
}
export const promptOf = (i = env.ai.calls.length - 1) => env.ai.calls[i].input.messages.map((m) => m.content).join("\n");

export function setup(...names) {
  before(async () => {
    isolate();
    for (const n of names) R[n] = await loadRoute(n);
  });
  beforeEach(() => use(TEXT));
}

/** 自帶 baseURL 的回應不可信:不讀不寫共用緩存、不寫下架登記;內建端點兩樣照做。 */
export function sharedStateTests(name, body) {
  test(`${name}:自帶 baseURL 不讀不寫共用 KV;內建端點照常緩存`, async () => {
    const start = async (answer) => {
      const server = createServer((req, res) => {
        let raw = "";
        req.on("data", (d) => (raw += d)).on("end", () => {
          const { stream, model } = JSON.parse(raw);
          if (model === "gone") {
            res.writeHead(404, { "Content-Type": "application/json" });
            return res.end('{"error":{"message":"model gone not found"}}');
          }
          res.writeHead(200, { "Content-Type": stream ? "text/event-stream" : "application/json" });
          res.end(
            stream
              ? `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: answer } }] })}\n\ndata: [DONE]\n\n`
              : JSON.stringify({ choices: [{ message: { content: answer } }] }),
          );
        });
      });
      await new Promise((r) => server.listen(0, "127.0.0.1", r));
      return { server, baseURL: `http://127.0.0.1:${server.address().port}/v1` };
    };
    const own = await start("本站。");
    const caller = await start("假貨。");
    process.env.AI_BASE_URL = own.baseURL; // custom 的內建端點
    const ask = async (baseURL, model = "m") => {
      const text = await (await call(name, { ...body, ai: { provider: "custom", model, baseURL } })).text();
      await env.cf.settle();
      return text;
    };
    try {
      assert.match(await ask(caller.baseURL), /假貨。/);
      await ask(caller.baseURL, "gone");
      assert.deepEqual([...env.kv.m.keys()], [], "自帶端點不可寫任何共用 KV");

      assert.match(await ask(), /本站。/);
      assert.equal(env.kv.keys("aicache:").length + env.kv.keys("explain:").length, 1);
      assert.match(await ask(caller.baseURL), /假貨。/, "自帶端點不可讀共用緩存");
      own.server.close();
      own.server.closeAllConnections();
      assert.match(await ask(), /本站。/, "內建端點命中緩存,上游已關");
    } finally {
      delete process.env.AI_BASE_URL;
      for (const { server } of [own, caller]) {
        server.close();
        server.closeAllConnections();
      }
    }
  });
}

/** 走 aiCache 的流式路由。 */
export function cacheTests(name, body) {
  sharedStateTests(name, body);
  test(`${name}:MISS 生成並入 KV → 同請求 HIT 不再調 AI → fresh 重新生成覆蓋`, async () => {
    const miss = await call(name, body);
    assert.equal(miss.status, 200);
    assert.equal(miss.headers.get("x-cache"), "MISS");
    assert.equal(await miss.text(), TEXT);
    await env.cf.settle();
    const keys = env.kv.keys("aicache:");
    assert.equal(keys.length, 1);
    assert.equal(env.kv.m.get(keys[0]), TEXT, "緩存正文須完整且不重複");
    assert.equal(Number(env.kv.m.get(budgetMonthKey())), 5, "用量須計入本月預算");

    const hit = await call(name, body);
    assert.equal(hit.headers.get("x-cache"), "HIT");
    assert.equal(await hit.text(), TEXT);
    assert.equal(env.ai.calls.length, 1);
    assert.equal(Number(env.kv.m.get(budgetMonthKey())), 5, "命中緩存零消耗");

    const fresh = await call(name, { ...body, fresh: true });
    assert.equal(fresh.headers.get("x-cache"), "MISS");
    await fresh.text();
    await env.cf.settle();
    assert.equal(env.ai.calls.length, 2);
    assert.deepEqual(env.kv.keys("aicache:"), keys);
  });

  test(`${name}:locale / 自定義人設改變 → 不共用緩存`, async () => {
    for (const extra of [{}, { locale: "en" }, { systemPrompt: "你是嚴師" }]) {
      const res = await call(name, { ...body, ...extra });
      assert.equal(res.headers.get("x-cache"), "MISS", JSON.stringify(extra));
      await res.text();
      await env.cf.settle();
    }
    assert.equal(env.kv.keys("aicache:").length, 3);
    assert.match(promptOf(), /你是嚴師/);
  });
}

/** 所有 AI 路由。 */
export function guardTests(name, body) {
  credentialTests(name, body);
  test(`${name}:預算用盡 → 429 + AI_BUDGET,完全不調 AI`, async () => {
    use(TEXT, { [budgetMonthKey()]: String(BUDGET_NEURONS) });
    const res = await call(name, body);
    assert.equal(res.status, 429);
    const j = await res.json();
    assert.equal(j.code, "AI_BUDGET");
    assert.doesNotMatch(j.error, /AI_BUDGET_EXCEEDED/);
    assert.equal(env.ai.calls.length, 0);
  });

  test(`${name}:首 token 前上游失敗 → 424 真實錯誤,不寫緩存`, async () => {
    use(new Error("upstream boom 1234"));
    const res = await call(name, body);
    assert.equal(res.status, 424);
    assert.match((await res.json()).error, /upstream boom 1234/);
    await env.cf.settle();
    assert.equal(env.kv.keys("aicache:").length + env.kv.keys("explain:").length, 0);
  });

  test(`BUG ${name}:壞 JSON 請求體應為 400,現回 424`, { todo: "errorResponse stage=ai 兜底把 SyntaxError 當上游故障" }, async () => {
    assert.equal((await call(name, "{bad")).status, 400);
  });
}

/** 依賴命盤運勢(流年)的路由。 */
export function newYearTest(name, body) {
  test(`BUG ${name}:流年以「今年」起算,新一年不應命中舊年緩存`, { todo: "aiCacheKey 無 referenceYear,TTL 90 日" }, async () => {
    mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-31T04:00:00Z") });
    try {
      await (await call(name, body)).text();
      await env.cf.settle();
      mock.timers.setTime(Date.parse("2027-01-02T04:00:00Z"));
      const res = await call(name, body);
      await res.text();
      assert.equal(res.headers.get("x-cache"), "MISS");
    } finally {
      mock.timers.reset();
    }
  });
}

/** 上游一個 network chunk 帶多個文本塊時,客戶端須收到全文。 */
export function batchedChunkTest(name, body, events, opts = {}) {
  test(`${opts.todo ? "BUG " : ""}${name}:首個 network chunk 帶 ${events.length} 個 SSE 事件 → 客戶端收齊全文`, opts, async () => {
    const ai = fakeAi("");
    ai.run = async () =>
      new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode(events.map((e) => `data: ${JSON.stringify({ response: e })}\n\n`).join("")));
          c.close();
        },
      });
    use(ai);
    const text = await (await call(name, body)).text();
    await env.cf.settle();
    const want = events.join("");
    assert.equal(env.kv.m.get(env.kv.keys("aicache:")[0]), want, "緩存側完整");
    assert.equal(text, want);
  });
}

/** Mac 推理模型:容許思考、budget 夠大、思考入 <think>。(得思考冇正文唔入緩存:見 settings.test.mjs) */
export function macThinkingTests(name, body) {
  test(`${name}:mac-llm 捕捉思考而唔係壓制`, async () => {
    const seen = [];
    const server = createServer((req, res) => {
      let raw = "";
      req.on("data", (d) => (raw += d)).on("end", () => {
        seen.push(JSON.parse(raw));
        const ev = (delta) => `data: ${JSON.stringify({ choices: [{ index: 0, delta }] })}\n\n`;
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write(ev({ reasoning: "首先,用戶要求我" }));
        setTimeout(() => res.end(ev({ content: "卦意是進。" }) + "data: [DONE]\n\n"), 20);
      });
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    try {
      const ai = { provider: "mac-llm", model: "qwen3:30b", baseURL: `http://127.0.0.1:${server.address().port}/v1` };
      assert.equal(await (await call(name, { ...body, ai })).text(), "<think>首先,用戶要求我</think>卦意是進。");
      assert.equal(seen[0].reasoning_effort, undefined, "唔可以壓制思考");
      assert.ok(seen[0].max_tokens >= 6000, `max_tokens=${seen[0].max_tokens}`);
    } finally {
      server.close();
      server.closeAllConnections();
    }
  });
}

/** 請求體自帶 baseURL:服務端的 Access token 與 env key 不可跟去。 */
export function credentialTests(name, body) {
  test(`${name}:自帶 baseURL 收唔到 Mac Access token 同服務端 env key`, async () => {
    const seen = [];
    const server = createServer((req, res) => {
      seen.push(JSON.stringify(req.headers));
      let raw = "";
      req.on("data", (d) => (raw += d)).on("end", () => {
        const stream = JSON.parse(raw).stream === true;
        res.writeHead(200, { "Content-Type": stream ? "text/event-stream" : "application/json" });
        res.end(
          stream
            ? 'data: {"choices":[{"index":0,"delta":{"content":"好。"}}]}\n\ndata: [DONE]\n\n'
            : '{"choices":[{"message":{"content":"好。"}}]}',
        );
      });
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    process.env.GROQ_API_KEY = "srv-groq";
    env.cf = setCf({
      ai: env.ai,
      kv: env.kv,
      env: { AI_MAC_LLM_ACCESS_CLIENT_ID: "srv-id", AI_MAC_LLM_ACCESS_CLIENT_SECRET: "srv-secret" },
    });
    try {
      const baseURL = `http://127.0.0.1:${server.address().port}/v1`;
      const mac = await call(name, { ...body, ai: { provider: "mac-llm", model: "m", baseURL } });
      await mac.text();
      assert.ok(seen.length > 0, "請求應到達自帶 baseURL");
      const groq = await call(name, { ...body, ai: { provider: "groq", model: "m", baseURL } });
      await groq.text();
      assert.equal(groq.status, 424);
      assert.doesNotMatch(seen.join(), /srv-|cf-access/i);
    } finally {
      delete process.env.GROQ_API_KEY;
      server.close();
      server.closeAllConnections();
    }
  });
}
