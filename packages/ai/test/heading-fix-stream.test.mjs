// 端到端覆盖 report.ts 的 HeadingFixStream(流式小标题修复):
// 经 workers-ai 假 binding 喂分块 SSE,断言流式输出 == 非流式 fixFortuneHeadings 的结果。
// 背景:弱模型输出 `### 庚辰運（–歲／–年）` 占位符,服务端兜底修复;此前只测了纯函数,未测流包装。
import { test } from "node:test";
import assert from "node:assert/strict";
import { castChart, analyzeFortune } from "@numerology/engine";
import {
  streamFortuneSection,
  streamFortuneReport,
  streamReportSection,
  generateFortuneReport,
  fixFortuneHeadings,
} from "../dist/index.js";

const birth = { year: 1990, month: 3, day: 18, hour: 14, minute: 0, gender: "男" };
const chart = castChart(birth);
const fortune = analyzeFortune(birth, { referenceYear: 2026, now: new Date("2026-06-01T00:00:00Z") });
const step = fortune.bazi.daYun.find((d) => d.ganZhi && d.startYear > 0);
const year = fortune.bazi.liuNian[0];

function memKv() {
  const m = new Map();
  return { get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); } };
}

function sseStream(events) {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) {
      for (const e of events) c.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
      c.enqueue(enc.encode("data: [DONE]\n\n"));
      c.close();
    },
  });
}

/** 把 raw 切成固定大小的 delta(故意切在行中间,验证按行缓冲)。 */
function chunk(raw, size) {
  const out = [];
  for (let i = 0; i < raw.length; i += size) out.push({ response: raw.slice(i, i + size) });
  return out;
}

function aiOpts(chunks) {
  return { provider: "workers-ai", aiBinding: { ai: { run: async () => sseStream(chunks) }, kv: memKv() } };
}

async function collect(stream) {
  const got = [];
  stream.on("text", (d) => got.push(d));
  await stream.finalMessage();
  return got.join("");
}

// 模型漂移样本:大运 + 流年小标题都是占位符,末行无换行(考验 finalMessage 冲刷尾巴)
const RAW = [
  "## 二、大運逐步精講",
  "",
  `### ${step.ganZhi}運（–歲／–年）`,
  "正文第一段。",
  `### ${year.year}年（–，–歲）`,
  "末行沒有換行",
].join("\n");

test("前提:fixFortuneHeadings 确实会改写 RAW(否则下列断言无意义)", () => {
  const fixed = fixFortuneHeadings(RAW, fortune, "zht");
  assert.notEqual(fixed, RAW);
  assert.ok(!fixed.includes("–歲／–年"));
  assert.ok(fixed.includes(String(step.startYear)), "大运小标题应补上起始年");
});

for (const size of [1, 3, 7, 64, 10_000]) {
  test(`streamFortuneSection:delta 大小 ${size} 时流式输出 == 非流式修复结果`, async () => {
    const out = await collect(streamFortuneSection(chart, "dayun", { fortune, ai: aiOpts(chunk(RAW, size)) }));
    assert.equal(out, fixFortuneHeadings(RAW, fortune, "zht"));
  });
}

test("streamFortuneSection:尾行无换行也在 finalMessage 时输出,不丢字", async () => {
  const out = await collect(streamFortuneSection(chart, "dayun", { fortune, ai: aiOpts(chunk(RAW, 5)) }));
  assert.ok(out.endsWith("末行沒有換行"), `尾行丢失: ${JSON.stringify(out.slice(-20))}`);
});

test("streamFortuneSection:各 locale 下流式 == 非流式", async () => {
  for (const locale of ["zht", "zhs", "en"]) {
    const out = await collect(streamFortuneSection(chart, "dayun", { fortune, locale, ai: aiOpts(chunk(RAW, 4)) }));
    assert.equal(out, fixFortuneHeadings(RAW, fortune, locale), locale);
  }
});

test("streamFortuneReport:整篇流式同样修复小标题", async () => {
  const out = await collect(streamFortuneReport(chart, { fortune, ai: aiOpts(chunk(RAW, 6)) }));
  assert.equal(out, fixFortuneHeadings(RAW, fortune, "zht"));
});

test("无 fortune 时不包装:原文逐字透传(占位符保留)", async () => {
  const out = await collect(streamFortuneSection(chart, "dayun", { ai: aiOpts(chunk(RAW, 6)) }));
  assert.equal(out, RAW);
});

test("generateFortuneReport(非流式):返回已修复的 markdown", async () => {
  const kv = memKv();
  const ai = { provider: "workers-ai", aiBinding: { ai: { run: async () => ({ response: RAW, usage: { neurons: 0.1 } }) }, kv } };
  const r = await generateFortuneReport(chart, { fortune, ai });
  assert.equal(r.markdown, fixFortuneHeadings(RAW, fortune, "zht"));
});

test("上游报错:finalMessage 经包装后仍 reject,不被吞掉", async () => {
  const ai = { provider: "workers-ai", aiBinding: { ai: { run: async () => { throw new Error("upstream 500"); } }, kv: memKv() } };
  const s = streamFortuneSection(chart, "dayun", { fortune, ai });
  s.on("error", () => {});
  await assert.rejects(s.finalMessage(), /upstream 500/);
});

test("未知章节 key 同步抛错,不向模型发请求", () => {
  assert.throws(() => streamFortuneSection(chart, "nope", { fortune }), /未知大运流年章节/);
  assert.throws(() => streamReportSection(chart, "nope", {}), /未知报告章节/);
});
