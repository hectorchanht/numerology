// POST /api/yijing/interpret、/api/yijing/liuyao-interpret、/api/explain
import { test } from "node:test";
import assert from "node:assert/strict";
import { LINES, TEXT, env, call, promptOf, setup, cacheTests, guardTests, batchedChunkTest } from "./helpers/aiRouteSuite.mjs";

const GUA = { hexagram: 1, lines: LINES };
const LIUYAO = { lines: LINES, date: "2026-12-21" };
setup("yijing/interpret", "yijing/liuyao-interpret", "explain");
cacheTests("yijing/interpret", GUA);
guardTests("yijing/interpret", GUA);
cacheTests("yijing/liuyao-interpret", LIUYAO);
guardTests("yijing/liuyao-interpret", LIUYAO);
guardTests("explain", { text: "用神" });
batchedChunkTest("yijing/interpret", GUA, ["第一。", "第二。", "第三。"], { todo: "streamToPrimedResponse 首塊後才掛第二個監聽器,同一 tick 內其餘塊遺失" });

test("yijing/interpret:以爻重算卦,不信客戶端 hexagram;問題截 200 字並分開緩存", async () => {
  await (await call("yijing/interpret", { hexagram: 2, lines: LINES, question: "問".repeat(300) })).text();
  await env.cf.settle();
  const p = promptOf();
  assert.match(p, /乾.*第1卦/);
  assert.match(p, /變卦:.*姤/);
  assert.equal(p.match(/所問之事:(問+)/)[1].length, 200);
  const res = await call("yijing/interpret", { hexagram: 1, lines: LINES });
  assert.equal(res.headers.get("x-cache"), "MISS");
  await res.text();
});

test("yijing 兩路由:非法 lines / hexagram / date → 400,不調 AI", async () => {
  const bad = [
    ["yijing/interpret", { hexagram: 65, lines: LINES }],
    ["yijing/interpret", { hexagram: 1, lines: [1, 7, 7, 7, 7, 7] }],
    ["yijing/interpret", { hexagram: 1, lines: [7, 7] }],
    ["yijing/liuyao-interpret", { lines: "777777", date: "2026-12-21" }],
    ["yijing/liuyao-interpret", { lines: LINES, date: "21/12/2026" }],
    ["yijing/liuyao-interpret", { lines: LINES, date: "2026-02-30" }],
  ];
  for (const [name, body] of bad) assert.equal((await call(name, body)).status, 400, JSON.stringify(body));
  assert.equal(env.ai.calls.length, 0);
});

test("explain:首次生成入 KV,再問 cached;zhs 輸出鎖簡體", async () => {
  assert.deepEqual(await (await call("explain", { text: "用神" })).json(), { answer: TEXT });
  assert.deepEqual(await (await call("explain", { text: " 用神 " })).json(), { answer: TEXT, cached: true });
  assert.equal(env.ai.calls.length, 1);
  const zhs = await (await call("explain", { text: "用神", locale: "zhs" })).json();
  assert.equal(zhs.answer, "结论先行。这是测试回答。");
});

test("BUG explain:用戶輸入過短/過長應為 400,現回 502", { todo: "http.ts VALIDATION_RE 不認這兩句訊息" }, async () => {
  assert.equal((await call("explain", { text: "用" })).status, 400);
  assert.equal((await call("explain", { text: "長".repeat(41) })).status, 400);
});
