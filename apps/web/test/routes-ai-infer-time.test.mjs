// POST /api/infer-time
import { test } from "node:test";
import assert from "node:assert/strict";
import { BIRTH, call, promptOf, setup, guardTests, macThinkingTests } from "./helpers/aiRouteSuite.mjs";

setup("infer-time");
guardTests("infer-time", { input: BIRTH });
macThinkingTests("infer-time", { input: BIRTH }, { cached: false });

test("infer-time:12 時辰候選入 prompt;歷史只帶最近 16 輪", async () => {
  const history = Array.from({ length: 18 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `第${i}輪#` }));
  await (await call("infer-time", { input: BIRTH, message: "我有兄弟", history })).text();
  const p = promptOf();
  for (const s of ["子时", "午时", "亥时", "我有兄弟", "第2輪#", "第17輪#"]) assert.ok(p.includes(s), s);
  assert.ok(!p.includes("第1輪#"));
});
