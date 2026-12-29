// Anthropic 適配 + 追問 / 時辰推斷 / 非流式報告:全部打本地假端點,不出外網。
// ANTHROPIC_BASE_URL 由 SDK 建 client 時讀取,故可把官方端點換成 127.0.0.1。
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { castChart, castHourCandidates } from "@numerology/engine";
import {
  answerFollowUp, streamFollowUp, CHAT_MAX_TOKENS,
  inferHour, streamHourInference, HOUR_INFER_MAX_TOKENS,
  generateReport, chatComplete, chatStream,
} from "../dist/index.js";

const BIRTH = { year: 1990, month: 5, day: 20, hour: 10, minute: 0, gender: "男" };
const chart = castChart(BIRTH);
const seen = [];
let server, base;
let status = 200;

const sse = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;

before(async () => {
  for (const k of Object.keys(process.env)) if (/^AI_|_API_KEY$|_BASE_URL$/.test(k)) delete process.env[k];
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c)).on("end", () => {
      const body = JSON.parse(raw);
      seen.push({ url: req.url, headers: req.headers, body });
      if (status !== 200) {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }));
        return;
      }
      if (req.url.endsWith("/chat/completions")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { content: "兼容端點回答" } }], usage: { prompt_tokens: 3, completion_tokens: 4 } }));
        return;
      }
      const message = {
        id: "m", type: "message", role: "assistant", model: body.model, stop_reason: "end_turn", stop_sequence: null,
        usage: { input_tokens: 11, output_tokens: 7, cache_creation_input_tokens: 5, cache_read_input_tokens: null },
      };
      if (!body.stream) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ...message, content: [{ type: "text", text: "甲" }, { type: "thinking", thinking: "內部", signature: "" }, { type: "text", text: "乙" }] }));
        return;
      }
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end(
        sse("message_start", { message: { ...message, content: [] } }) +
        sse("content_block_start", { index: 0, content_block: { type: "text", text: "" } }) +
        ["適合", "創業。"].map((text) => sse("content_block_delta", { index: 0, delta: { type: "text_delta", text } })).join("") +
        sse("content_block_stop", { index: 0 }) +
        sse("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 7 } }) +
        sse("message_stop", {}),
      );
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  process.env.ANTHROPIC_BASE_URL = base;
});
after(() => {
  delete process.env.ANTHROPIC_BASE_URL;
  server.close();
  server.closeAllConnections();
});
beforeEach(() => {
  seen.length = 0;
  status = 200;
});

const ai = { provider: "anthropic", apiKey: "k-user", model: "claude-test" };
const textOf = async (stream) => {
  let out = "";
  stream.on("text", (d) => (out += d));
  await stream.finalMessage();
  return out;
};

test("anthropic 非流式:只拼 text block,usage 對映(null cache → 0),key 走 x-api-key", async () => {
  const r = await chatComplete({
    kind: "chat", maxTokens: 9, system: [{ text: "大塊", cache: true }, { text: "尾" }], messages: [{ role: "user", content: "問" }],
  }, ai);
  assert.equal(r.text, "甲乙");
  assert.deepEqual(r.usage, { inputTokens: 11, outputTokens: 7, cacheCreationTokens: 5, cacheReadTokens: 0 });
  const { headers, body, url } = seen[0];
  assert.match(url, /^\/v1\/messages/);
  assert.equal(headers["x-api-key"], "k-user");
  assert.equal(body.max_tokens, 9);
  assert.deepEqual(body.system, [
    { type: "text", text: "大塊", cache_control: { type: "ephemeral" } },
    { type: "text", text: "尾" },
  ]);
});

test("anthropic:請求方 baseURL 一律不理,只去官方端點", async () => {
  await chatComplete({ kind: "chat", maxTokens: 9, system: [], messages: [{ role: "user", content: "問" }] },
    { ...ai, baseURL: "http://127.0.0.1:1/evil" });
  assert.equal(seen.length, 1);
});

test("anthropic 流式:逐段 text,自定義人設排 system 最末", async () => {
  const s = chatStream({ kind: "chat", maxTokens: 9, system: [{ text: "底" }], messages: [{ role: "user", content: "問" }] },
    { ...ai, customSystemPrompt: "你係嚴師" });
  assert.equal(await textOf(s), "適合創業。");
  assert.equal(seen[0].body.stream, true);
  assert.equal(seen[0].body.system[0].text, "底");
  assert.match(seen[0].body.system.at(-1).text, /你係嚴師/);
});

test("anthropic 401:真實錯誤透出,不重試、不吞掉", async () => {
  status = 401;
  await assert.rejects(chatComplete({ kind: "chat", maxTokens: 9, system: [], messages: [{ role: "user", content: "問" }] }, ai),
    (e) => e.status === 401 && /invalid x-api-key/.test(e.message));
  assert.equal(seen.length, 1);
});

test("追問:流式與非流式送出同一 prompt(命盤事實 + 作答規矩 + 歷史在前、問題在尾)", async () => {
  const history = [{ role: "user", content: "舊問" }, { role: "assistant", content: "舊答" }];
  const r = await answerFollowUp(chart, history, "適合創業嗎", { ai });
  assert.equal(r.text, "甲乙");
  assert.equal(await textOf(streamFollowUp(chart, history, "適合創業嗎", { ai })), "適合創業。");
  const [a, b] = seen.map((s) => s.body);
  assert.deepEqual(a.messages, [...history, { role: "user", content: "適合創業嗎" }]);
  assert.deepEqual(b.messages, a.messages);
  assert.deepEqual(b.system, a.system);
  assert.equal(a.max_tokens, CHAT_MAX_TOKENS);
  const system = a.system.map((s) => s.text).join("\n");
  assert.ok(system.includes(chart.bazi.fourPillars.day.ganZhi), "須帶日柱");
  assert.match(a.system.at(-1).text, /对话作答规矩/);
});

test("generateReport:一次過報告帶命盤,maxTokens 可覆蓋", async () => {
  const r = await generateReport(chart, { ai, maxTokens: 123, locale: "en" });
  assert.equal(r.markdown, "甲乙");
  assert.equal(r.usage.outputTokens, 7);
  assert.equal(seen[0].body.max_tokens, 123);
  assert.ok(seen[0].body.system.some((s) => s.text.includes(chart.bazi.fourPillars.day.ganZhi)));
});

test("inferHour:空訊息變開場白,12 時辰候選齊入 system;與流式版同 prompt", async () => {
  // inferHour 不收 BYOK,只讀服務端 env → 用 custom + 本地端點。
  Object.assign(process.env, { AI_PROVIDER: "custom", AI_BASE_URL: `${base}/v1`, AI_MODEL_CHAT: "m" });
  try {
    const cands = castHourCandidates({ year: 1990, month: 5, day: 20, gender: "男" });
    const r = await inferHour(cands, [], "   ");
    assert.equal(r.text, "兼容端點回答");
    assert.equal(r.usage.inputTokens, 3);
    const { body } = seen[0];
    assert.equal(body.max_tokens, HOUR_INFER_MAX_TOKENS);
    assert.match(body.messages.at(-1).content, /^\(开始\)/);
    for (const c of cands) assert.ok(body.messages[0].content.includes(`${c.shichen}(${c.range}):时柱 ${c.baziHour.ganZhi}`), c.shichen);

    await textOf(streamHourInference(cands, [], "  ", { ai }));
    assert.match(seen[1].body.messages.at(-1).content, /^\(开始\)/);
    await inferHour(cands, [{ role: "assistant", content: "你幾高?" }], " 一米八 ");
    assert.deepEqual(seen[2].body.messages.slice(1), [{ role: "assistant", content: "你幾高?" }, { role: "user", content: "一米八" }]);
  } finally {
    for (const k of ["AI_PROVIDER", "AI_BASE_URL", "AI_MODEL_CHAT"]) delete process.env[k];
  }
});
