import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// —— 預算耗盡:429 + AI_BUDGET 碼,消息原樣(去掉內部標記) ——
test("http:预算耗尽 → 429 附 AI_BUDGET 码", async () => {
  const { classifyError } = await import("../test-dist/http.js");
  const r = classifyError(new Error("AI_BUDGET_EXCEEDED:本月 Workers AI 用量已達上限($2)"), "ai");
  assert.equal(r.status, 429);
  assert.equal(r.code, "AI_BUDGET");
  assert.equal(r.message, "本月 Workers AI 用量已達上限($2)");
});

// —— 模型下架錯誤碼:404 + 模型消息 → 424 且附 MODEL_NOT_FOUND ——
test("http:模型下架 404 附 MODEL_NOT_FOUND 码,其它 404 不附", async () => {
  const { classifyError } = await import("../test-dist/http.js");
  const mkErr = (status, message) => {
    const e = new Error(message);
    e.status = status;
    return e;
  };
  const dead = classifyError(mkErr(404, "404 The model gemini-2.5-flash is no longer available"), "ai");
  assert.equal(dead.status, 424);
  assert.equal(dead.code, "MODEL_NOT_FOUND");
  const other = classifyError(mkErr(404, "404 page not found"), "ai");
  assert.equal(other.status, 424);
  assert.equal(other.code, undefined);
});

// —— Cloudflare 會將正式網域上 502/504 嘅 body 換成 "error code: 502" → 任何路由都唔可以用 ——
test("上游錯誤狀態碼唔可以係 5xx;JSON body 帶真實原因", async () => {
  const { errorResponse } = await import("../test-dist/http.js");
  const errs = [
    Object.assign(new Error("401 Missing Authentication header"), { status: 401 }),
    Object.assign(new Error("502 bad gateway"), { status: 502 }),
    new Error("AI 请求超时:20s 内未收到首个文本块"),
    new Error("mystery"),
  ];
  for (const e of errs) {
    const r = errorResponse(e, { stage: "ai" });
    assert.ok(r.status >= 400 && r.status < 500, `${e.message} → ${r.status}`);
    assert.equal((await r.json()).error, e.message);
  }
});

test("API 路由冇寫死 5xx 狀態碼", () => {
  const api = fileURLToPath(new URL("../app/api", import.meta.url));
  const files = readdirSync(api, { recursive: true }).filter((f) => f.endsWith("route.ts"));
  assert.ok(files.length >= 9);
  for (const f of files) assert.doesNotMatch(readFileSync(join(api, f), "utf8"), /status:\s*5\d\d/, f);
});
