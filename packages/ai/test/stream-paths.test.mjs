// 流式出口覆盖:report.ts(HeadingFixStream / 各 stream*)、chat.ts、hourinfer.ts。
// 用 workers-ai 假 binding 驱动真实 chatStream,不发任何网络请求。
import { test } from "node:test";
import assert from "node:assert/strict";
import { castChart, analyzeFortune, castHourCandidates } from "@numerology/engine";
import {
  streamFortuneReport,
  streamFortuneSection,
  streamReport,
  streamReportSection,
  streamFollowUp,
  streamHourInference,
  buildHourInferSystem,
  fixFortuneHeadings,
  dayunHeadingLine,
  FORTUNE_SEGMENTS,
  REPORT_SEGMENTS,
} from "../dist/index.js";

const birth = { year: 1990, month: 3, day: 18, hour: 14, minute: 0, gender: "男" };
const chart = castChart(birth);
const fortune = analyzeFortune(birth, { referenceYear: 2026, yearsBack: 5, yearsAhead: 8 });

function memKv() {
  const m = new Map();
  return { get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); } };
}

function sseStream(chunks) {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) {
      for (const r of chunks) c.enqueue(enc.encode(`data: ${JSON.stringify({ response: r })}\n\n`));
      c.enqueue(enc.encode("data: [DONE]\n\n"));
      c.close();
    },
  });
}

/** 假 binding:记录请求,按给定分片吐出文本。 */
function aiOpts(chunks, captured = {}) {
  const binding = {
    run: async (model, input) => {
      captured.model = model;
      captured.input = input;
      return sseStream(chunks);
    },
  };
  return { provider: "workers-ai", aiBinding: { ai: binding, kv: memKv() } };
}

/** 把字符串切成固定长度分片(故意切断行与小标题)。 */
const slice = (s, n) => Array.from({ length: Math.ceil(s.length / n) }, (_, i) => s.slice(i * n, i * n + n));

async function drain(stream) {
  const got = [];
  stream.on("text", (d) => got.push(d));
  await stream.finalMessage();
  return got.join("");
}

const step0 = fortune.bazi.daYun[0];
const step1 = fortune.bazi.daYun[1];
const RAW = [
  "## 二、大運逐步精講",
  "",
  `### ${step0.ganZhi}運（–歲／–年）`,
  "正文第一段。",
  `### ${step1.ganZhi}運（- 歲/-）`,
  "正文第二段,末行无换行",
].join("\n");

test("streamFortuneReport:任意分片下流式修复结果 == 非流式 fixFortuneHeadings", async () => {
  const expected = fixFortuneHeadings(RAW, fortune, "zht");
  for (const n of [1, 3, 7, 64, RAW.length]) {
    const out = await drain(streamFortuneReport(chart, { fortune, ai: aiOpts(slice(RAW, n)) }));
    assert.equal(out, expected, `分片长度 ${n} 时流式与非流式不一致`);
  }
});

test("streamFortuneReport:占位符小标题被修成成品行,末行(无换行)在 finalMessage 时补发", async () => {
  const out = await drain(streamFortuneReport(chart, { fortune, ai: aiOpts(slice(RAW, 5)) }));
  assert.ok(out.includes(dayunHeadingLine(step0, "zht")), "第一步大运小标题应被修复");
  assert.ok(out.includes(dayunHeadingLine(step1, "zht")), "第二步大运小标题应被修复");
  assert.ok(!out.includes("–歲／–年"), "不应残留占位符");
  assert.ok(out.endsWith("正文第二段,末行无换行"), "无换行的尾巴不能丢");
});

test("streamFortuneSection:带 fortune 时同样套修复;未知章节抛错", async () => {
  const key = FORTUNE_SEGMENTS[0].key;
  const out = await drain(streamFortuneSection(chart, key, { fortune, ai: aiOpts(slice(RAW, 4)) }));
  assert.equal(out, fixFortuneHeadings(RAW, fortune, "zht"));
  assert.throws(() => streamFortuneSection(chart, "no-such-key", { fortune, ai: aiOpts([]) }), /未知大运流年章节/);
});

test("streamFortuneReport:无 fortune 时原样透传(不缓冲、不修改)", async () => {
  const chunks = slice(RAW, 6);
  const got = [];
  const s = streamFortuneReport(chart, { ai: aiOpts(chunks) });
  s.on("text", (d) => got.push(d));
  await s.finalMessage();
  assert.deepEqual(got, chunks, "无 fortune 应逐片原样转发");
});

test("HeadingFixStream:上游错误转发给 error 监听,finalMessage 拒绝", async () => {
  const binding = { run: async () => { throw new Error("upstream boom"); } };
  const s = streamFortuneReport(chart, {
    fortune,
    ai: { provider: "workers-ai", aiBinding: { ai: binding, kv: memKv() } },
  });
  const errs = [];
  s.on("error", (e) => errs.push(e));
  await assert.rejects(s.finalMessage(), /upstream boom/);
  assert.equal(errs.length, 1);
  assert.match(String(errs[0]), /upstream boom/);
});

test("streamReport / streamReportSection:文本原样透传;未知章节抛错", async () => {
  const chunks = ["甲", "乙\n", "### 丙"];
  assert.equal(await drain(streamReport(chart, { ai: aiOpts(chunks) })), "甲乙\n### 丙");
  const key = REPORT_SEGMENTS[0].key;
  assert.equal(await drain(streamReportSection(chart, key, { fortune, ai: aiOpts(chunks) })), "甲乙\n### 丙");
  assert.throws(() => streamReportSection(chart, "no-such-key", { ai: aiOpts([]) }), /未知报告章节/);
});

test("streamReportSection:maxTokens 默认 6000(SECTION_MAX_TOKENS),可覆盖", async () => {
  const cap = {};
  await drain(streamReportSection(chart, REPORT_SEGMENTS[0].key, { ai: aiOpts(["x"], cap) }));
  assert.equal(cap.input.max_tokens, 6000);
  const cap2 = {};
  await drain(streamReportSection(chart, REPORT_SEGMENTS[0].key, { maxTokens: 321, ai: aiOpts(["x"], cap2) }));
  assert.equal(cap2.input.max_tokens, 321);
});

test("streamFollowUp:history 按序在前、问题在最后,system 含命盘与作答规矩", async () => {
  const cap = {};
  const history = [
    { role: "user", content: "第一问" },
    { role: "assistant", content: "第一答" },
  ];
  const out = await drain(streamFollowUp(chart, history, "我适合创业吗?", { fortune, ai: aiOpts(["答"], cap) }));
  assert.equal(out, "答");
  const msgs = cap.input.messages;
  assert.equal(msgs[0].role, "system");
  assert.ok(msgs[0].content.includes(chart.bazi.fourPillars.day.ganZhi), "system 应含日柱");
  assert.ok(msgs[0].content.includes("对话作答规矩"), "system 应含对话作答规矩");
  const rest = msgs.slice(1);
  assert.equal(rest.length, 3);
  assert.ok(rest[0].content.endsWith("第一问"));
  assert.equal(rest[1].content, "第一答");
  assert.equal(rest[2].role, "user");
  assert.equal(rest[2].content, "我适合创业吗?");
  assert.equal(cap.input.max_tokens, 1800);
});

test("streamHourInference:空消息用开场白;system 含 12 时辰候选", async () => {
  const cands = castHourCandidates({ year: 1990, month: 3, day: 18, gender: "男" });
  assert.equal(cands.length, 12);
  const sys = buildHourInferSystem(cands, "zht");
  assert.equal(sys[1].cache, true, "候选表块应标记 cache");
  for (const c of cands) assert.ok(sys[1].text.includes(c.shichen), `候选表缺 ${c.shichen}`);

  const cap = {};
  await drain(streamHourInference(cands, [], "   ", { ai: aiOpts(["好"], cap) }));
  const last = cap.input.messages.at(-1);
  assert.equal(last.role, "user");
  assert.ok(last.content.includes("开始"), "空白消息应替换为开场白");

  const cap2 = {};
  await drain(streamHourInference(cands, [], "  我小时候常生病  ", { ai: aiOpts(["好"], cap2) }));
  assert.ok(cap2.input.messages.at(-1).content.endsWith("我小时候常生病"), "消息应 trim 后发送");
});
