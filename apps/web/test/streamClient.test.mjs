// 覆盖客户端流式读取 streamPost 与模型列表缓存 modelsCache(此前无测试)。
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { streamAnswer, streamPost } from "../test-dist/streamClient.js";
import { readModelsCache, writeModelsCache, clearModelsCache } from "../test-dist/modelsCache.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  delete globalThis.window;
});

/** 以给定字节块构造流式 Response。 */
function bytesResponse(chunks, init = {}) {
  return new Response(
    new ReadableStream({
      start(c) {
        for (const b of chunks) c.enqueue(b);
        c.close();
      },
    }),
    { status: 200, ...init },
  );
}

test("streamPost:多字节中文被切在 UTF-8 中间也能正确拼回", async () => {
  const bytes = new TextEncoder().encode("甲子日主,身旺喜洩。");
  // 每块 1 字节:每个汉字(3 字节)都被切开
  const chunks = [...bytes].map((b) => new Uint8Array([b]));
  let captured;
  globalThis.fetch = async (url, init) => {
    captured = { url, init };
    return bytesResponse(chunks);
  };
  const calls = [];
  await streamPost("/api/report", { a: 1 }, (t) => calls.push(t), { throttleMs: 0 });
  assert.equal(calls.at(-1), "甲子日主,身旺喜洩。");
  assert.ok(calls.every((t) => !t.includes("�")), "中途回调不应出现乱码替换符");
  assert.equal(captured.init.method, "POST");
  assert.equal(captured.init.headers["Content-Type"], "application/json");
  assert.equal(captured.init.body, JSON.stringify({ a: 1 }));
});

test("streamPost:回调传累计全文;节流下最后一次必为完整全文", async () => {
  const enc = new TextEncoder();
  globalThis.fetch = async () => bytesResponse(["一", "二", "三", "四"].map((s) => enc.encode(s)));
  const calls = [];
  await streamPost("/x", {}, (t) => calls.push(t), { throttleMs: 60_000 });
  // 大节流:首块触发一次,其余被节流,结尾保证补一次全文
  assert.equal(calls[0], "一");
  assert.equal(calls.at(-1), "一二三四");
  for (let i = 1; i < calls.length; i++) assert.ok(calls[i].startsWith(calls[i - 1]), "累计全文应单调增长");
});

test("streamPost:非 2xx 抛出服务端 error 文案并带上 code", async () => {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: "模型已下架", code: "MODEL_NOT_FOUND" }), { status: 404 });
  await assert.rejects(
    streamPost("/x", {}, () => {}),
    (e) => e.message === "模型已下架" && e.code === "MODEL_NOT_FOUND",
  );
});

test("streamPost:非 2xx 且 body 非 JSON 时回退到带状态码的通用错误", async () => {
  globalThis.fetch = async () => new Response("<html>502</html>", { status: 502 });
  await assert.rejects(streamPost("/x", {}, () => {}), (e) => e.message.includes("502") && e.code === undefined);
});

// —— modelsCache(localStorage 假实现) ——
function fakeLocalStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

test("modelsCache:写入后可读回;clear 只清本前缀的键", () => {
  globalThis.window = { localStorage: fakeLocalStorage() };
  window.localStorage.setItem("other-key", "keep");
  writeModelsCache("openrouter", [{ id: "m1", free: true }], "live");
  writeModelsCache("groq", [{ id: "m2" }], "static");
  assert.deepEqual(readModelsCache("openrouter"), { models: [{ id: "m1", free: true }], source: "live" });
  clearModelsCache();
  assert.equal(readModelsCache("openrouter"), null);
  assert.equal(readModelsCache("groq"), null);
  assert.equal(window.localStorage.getItem("other-key"), "keep", "不应清掉其它 app 的键");
});

test("modelsCache:过期(>24h)返回 null;损坏 JSON 返回 null 不抛", () => {
  globalThis.window = { localStorage: fakeLocalStorage() };
  window.localStorage.setItem(
    "numerology-models-openrouter",
    JSON.stringify({ at: Date.now() - 25 * 3600_000, models: [{ id: "old" }], source: "live" }),
  );
  assert.equal(readModelsCache("openrouter"), null);
  window.localStorage.setItem("numerology-models-groq", "{not json");
  assert.equal(readModelsCache("groq"), null);
});

test("modelsCache:无 window(SSR)时读写清均静默", () => {
  assert.equal(readModelsCache("openrouter"), null);
  assert.doesNotThrow(() => writeModelsCache("openrouter", [], "live"));
  assert.doesNotThrow(() => clearModelsCache());
});

test("streamAnswer:諗緊時交空字串,之後只交正文;從頭到尾唔會漏思考", async () => {
  const enc = new TextEncoder();
  globalThis.fetch = async () => bytesResponse(["<think>首先,用戶", "要求我…</think>", "卦意", "是進。"].map((s) => enc.encode(s)));
  const seen = [];
  await streamAnswer("/x", {}, (t) => seen.push(t), { throttleMs: 0 });
  assert.equal(seen[0], "");
  assert.equal(seen.at(-1), "卦意是進。");
  assert.ok(seen.every((t) => !/首先|think/.test(t)), JSON.stringify(seen));
});

test("streamAnswer:只有思考冇正文 → 拋錯;冇思考嘅答案原樣", async () => {
  const enc = new TextEncoder();
  globalThis.fetch = async () => bytesResponse([enc.encode("<think>諗到撞頂</think>")]);
  await assert.rejects(streamAnswer("/x", {}, () => {}), /未能/);
  globalThis.fetch = async () => bytesResponse([enc.encode("答案。")]);
  let got;
  await streamAnswer("/x", {}, (t) => (got = t));
  assert.equal(got, "答案。");
});

test("對話 / 解卦介面一律用 streamAnswer,唔會直接顯示原始流", () => {
  for (const f of ["app/yijing/AiInterpret.tsx", "components/ChatPanel.tsx", "components/TimeInferPanel.tsx"]) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.match(src, /streamAnswer\(/, f);
    assert.doesNotMatch(src, /streamPost/, f);
  }
});
