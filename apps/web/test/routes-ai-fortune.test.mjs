// POST /api/fortune
import { test } from "node:test";
import assert from "node:assert/strict";
import { BIRTH, env, call, setup, cacheTests, guardTests, batchedChunkTest } from "./helpers/aiRouteSuite.mjs";

const BODY = { input: BIRTH };
setup("fortune");
cacheTests("fortune", BODY);
guardTests("fortune", BODY);
// 小標題修復按行 fan-out:一塊多行 = 同一 tick 多次 emit(非流式 provider 一次吐全文時必然如此)。
batchedChunkTest("fortune", BODY, ["第一行\n第二行\n第三行\n"], { todo: "streamToPrimedResponse 首塊後才掛第二個監聽器,同一 tick 內其餘塊遺失" });

test("fortune:未知章節 → 400,不調 AI", async () => {
  assert.equal((await call("fortune", { input: BIRTH, section: "nope" })).status, 400);
  assert.equal(env.ai.calls.length, 0);
});
