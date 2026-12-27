// POST /api/chat
import http from "node:http";
import { test } from "node:test";
import assert from "node:assert/strict";
import { BIRTH, env, call, promptOf, setup, cacheTests, guardTests, macThinkingTests } from "./helpers/aiRouteSuite.mjs";

const BODY = { input: BIRTH, question: "事業如何" };
setup("chat");
cacheTests("chat", BODY);
guardTests("chat", BODY);
macThinkingTests("chat", BODY);

test("chat:空問題 400;歷史只帶最近 12 輪;不同歷史不共用緩存", async () => {
  assert.equal((await call("chat", { input: BIRTH, question: "  " })).status, 400);
  assert.equal(env.ai.calls.length, 0);
  const history = Array.from({ length: 14 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `第${i}輪#` }));
  await (await call("chat", { input: BIRTH, question: "再問", history })).text();
  await env.cf.settle();
  const p = promptOf();
  assert.ok(!p.includes("第1輪#") && p.includes("第2輪#") && p.includes("第13輪#"));
  const other = await call("chat", { input: BIRTH, question: "再問", history: history.slice(0, 4) });
  assert.equal(other.headers.get("x-cache"), "MISS");
  await other.text();
});

test("chat:BYOK key 只進上游 Authorization;不走 Workers AI、不計本站預算、不入 KV", async () => {
  const seen = [];
  const server = http.createServer((req, res) => {
    seen.push(req.headers.authorization);
    req.resume().on("end", () => {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end('data: {"id":"1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"自帶。"},"finish_reason":null}]}\n\ndata: [DONE]\n\n');
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const baseURL = `http://127.0.0.1:${server.address().port}`;
    const res = await call("chat", { ...BODY, ai: { provider: "custom", apiKey: "sk-user-9", baseURL, model: "m" } });
    assert.equal(await res.text(), "自帶。");
    await env.cf.settle();
    assert.deepEqual(seen, ["Bearer sk-user-9"]);
    assert.equal(env.ai.calls.length, 0);
    assert.equal(env.kv.keys("ai-budget:").length, 0);
    assert.ok(!JSON.stringify([...env.kv.m]).includes("sk-user-9"));
  } finally {
    server.close();
  }
});
