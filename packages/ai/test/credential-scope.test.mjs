// 服務端持有的憑證(Mac Access token、env API key)只可送往 provider 內建 baseURL。
// 請求方自帶 baseURL 只收到請求方自己的 key。零外網:openai SDK 換成 web shim,全部 fetch 由這裡截住。
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

let sent = [];
let reply = () => null;
globalThis.fetch = async (url, init) => {
  const call = { url: String(url), headers: new Headers(init?.headers) };
  sent.push(call);
  return (
    reply(call) ??
    (String(init?.body ?? "").includes('"stream":true')
      ? new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n', {
          headers: { "Content-Type": "text/event-stream" },
        })
      : Response.json({ choices: [{ message: { content: "ok" } }], usage: {} }))
  );
};
for (const k of Object.keys(process.env)) if (/^AI_|_API_KEY$|_BASE_URL$|_TOKEN$/.test(k)) delete process.env[k];
Object.assign(process.env, {
  AI_MAC_LLM_ACCESS_CLIENT_ID: "srv-id",
  AI_MAC_LLM_ACCESS_CLIENT_SECRET: "srv-secret",
  GEMINI_API_KEY: "srv-gemini",
  GROQ_API_KEY: "srv-groq",
  OPENROUTER_API_KEY: "srv-openrouter",
  POLLINATIONS_TOKEN: "srv-pollinations",
  AI_API_KEY: "srv-custom",
  AI_BASE_URL: "https://own.test/v1",
});
await import("openai/shims/web");
const { chatComplete, chatStream, sameBaseUrl } = await import("../dist/provider.js");

const EVIL = "https://evil.test/v1";
const MAC = "https://ollama.hectorchan.com/v1";
const extraHeaders = { "CF-Access-Client-Id": "srv-id2", "CF-Access-Client-Secret": "srv-secret2" };
const req = { kind: "chat", maxTokens: 10, system: [], messages: [{ role: "user", content: "hi" }] };
const dump = () => JSON.stringify(sent.map((c) => [c.url, ...c.headers]));
const modes = {
  complete: (o) => chatComplete(req, o),
  stream: (o) => chatStream(req, o).finalMessage(),
};
beforeEach(() => {
  sent = [];
  reply = () => null;
});

for (const [mode, run] of Object.entries(modes)) {
  test(`credential(${mode}):mac-llm / mac-mlx 自帶 baseURL → 不送 Access token`, async () => {
    for (const provider of ["mac-llm", "mac-mlx", " MAC-LLM "]) {
      await run({ provider, model: "m", baseURL: EVIL });
      await run({ provider, model: "m", baseURL: EVIL, extraHeaders });
    }
    assert.equal(sent.length, 6);
    assert.ok(sent.every((c) => c.url.startsWith(EVIL)));
    assert.doesNotMatch(dump(), /srv-|cf-access/i);
  });

  test(`credential(${mode}):貌似內建的 baseURL 一樣不送`, async () => {
    const urls = [
      "https://ollama.hectorchan.com.evil.test/v1",
      "https://ollama.hectorchan.com@evil.test/v1",
      "http://ollama.hectorchan.com/v1",
      "https://ollama.hectorchan.com/v1/../x",
      "https://ollama.hectorchan.com/v1?x=",
    ];
    for (const baseURL of urls) await run({ provider: "mac-llm", model: "m", baseURL, extraHeaders }).catch(() => {});
    assert.doesNotMatch(dump(), /srv-|cf-access/i);
  });

  test(`credential(${mode}):內建端點(冇傳 / 傳同一個)→ 照送 Access token`, async () => {
    await run({ provider: "mac-llm", model: "m", extraHeaders });
    await run({ provider: "mac-llm", model: "m" });
    await run({ provider: "mac-llm", model: "m", baseURL: `${MAC}/`, extraHeaders });
    assert.deepEqual(sent.map((c) => c.headers.get("cf-access-client-secret")), ["srv-secret2", "srv-secret", "srv-secret2"]);
    assert.ok(sent.every((c) => c.url === `${MAC}/chat/completions`));
  });

  test(`credential(${mode}):env key 不送往自帶 baseURL;冇 key → 報缺 key,唔發請求`, async () => {
    for (const provider of ["gemini", "groq", "openrouter"]) {
      await assert.rejects(async () => run({ provider, model: "m", baseURL: EVIL }), /缺少 .* API key/);
    }
    assert.equal(sent.length, 0);
    await run({ provider: "pollinations", model: "m", baseURL: EVIL });
    await run({ provider: "custom", model: "m", baseURL: EVIL });
    assert.equal(sent.length, 2);
    assert.doesNotMatch(dump(), /srv-/);
  });

  test(`credential(${mode}):自帶 key 去自帶 baseURL;env key 去內建端點`, async () => {
    await run({ provider: "groq", model: "m", baseURL: EVIL, apiKey: "sk-user" });
    await run({ provider: "groq", model: "m" });
    await run({ provider: "custom", model: "m" });
    assert.deepEqual(sent.map((c) => [new URL(c.url).host, c.headers.get("authorization")]), [
      ["evil.test", "Bearer sk-user"],
      ["api.groq.com", "Bearer srv-groq"],
      ["own.test", "Bearer srv-custom"],
    ]);
  });

  test(`credential(${mode}):404 回落拉 /models 亦不送 Access token`, async () => {
    reply = (c) =>
      c.url.endsWith("/models")
        ? Response.json({ data: [{ id: "other" }] })
        : sent.length === 1
          ? Response.json({ error: { message: "model not found" } }, { status: 404 })
          : null;
    await run({ provider: "mac-llm", baseURL: `${EVIL}/${mode}`, extraHeaders });
    assert.equal(sent.length, 3);
    assert.ok(sent[1].url.endsWith("/models"));
    assert.doesNotMatch(dump(), /srv-|cf-access/i);
  });
}

test("credential:sameBaseUrl 只忽略首尾空白與尾斜線,空值永不相等", () => {
  assert.ok(sameBaseUrl(` ${MAC}// `, MAC));
  assert.ok(!sameBaseUrl("", ""));
  assert.ok(!sameBaseUrl(undefined, undefined));
  assert.ok(!sameBaseUrl(MAC.toUpperCase(), MAC));
});
