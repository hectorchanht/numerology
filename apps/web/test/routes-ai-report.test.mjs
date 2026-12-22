// POST /api/report
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeAi } from "./helpers/loadRoute.mjs";
import { budgetMonthKey } from "@numerology/ai";
import { BIRTH, TEXT, env, use, call, setup, cacheTests, guardTests, batchedChunkTest } from "./helpers/aiRouteSuite.mjs";

const BODY = { input: BIRTH, section: "crosssystem" };
setup("report");
cacheTests("report", BODY);
guardTests("report", BODY);
batchedChunkTest("report", BODY, ["第一。", "第二。", "第三。"], { todo: "streamToPrimedResponse 首塊後才掛第二個監聽器,同一 tick 內其餘塊遺失" });

/** 吐一塊(連 usage)後中途斷流的 binding。 */
function breakingAi() {
  const a = fakeAi(TEXT);
  a.run = async () => {
    let n = 0;
    return new ReadableStream({
      async pull(c) {
        if (n++ > 0) await new Promise((r) => setTimeout(r, 20)); // 讓首塊先到達客戶端
        if (n === 1) c.enqueue(new TextEncoder().encode('data: {"response":"半截。","usage":{"neurons":7}}\n\n'));
        else c.error(new Error("mid-stream drop"));
      },
    });
  };
  return a;
}

test("report:中途斷流 → 客戶端收到錯誤,半截正文不入緩存", async () => {
  use(breakingAi());
  const res = await call("report", BODY);
  assert.equal(res.status, 200);
  await assert.rejects(res.text(), /mid-stream drop/);
  await env.cf.settle();
  assert.equal(env.kv.keys("aicache:").length, 0);
});

test("BUG 預算:中途斷流已耗 neurons 應計入 $2 上限,現漏記", { todo: "WorkersAITextStream.run 只在成功後 recordUsage" }, async () => {
  use(breakingAi());
  const res = await call("report", BODY);
  await res.text().catch(() => {});
  await env.cf.settle();
  assert.equal(Number(env.kv.m.get(budgetMonthKey()) ?? 0), 7);
});

test("report:lens 分開緩存,但 crosssystem 節不受 lens 影響(共用一份)", async () => {
  const x = async (body) => {
    const r = await call("report", { input: BIRTH, ...body });
    await r.text();
    await env.cf.settle();
    return r.headers.get("x-cache");
  };
  assert.equal(await x({ section: "crosssystem", lens: "bazi" }), "MISS");
  assert.equal(await x({ section: "crosssystem", lens: "ziwei" }), "HIT");
  assert.equal(await x({ lens: "bazi" }), "MISS");
  assert.equal(await x({ lens: "ziwei" }), "MISS");
});

test("report:未知章節 → 400,不調 AI", async () => {
  assert.equal((await call("report", { input: BIRTH, section: "nope" })).status, 400);
  assert.equal(env.ai.calls.length, 0);
});
