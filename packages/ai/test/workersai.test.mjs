import { test} from "node:test";
import assert from "node:assert/strict";
import { chatStream, chatComplete} from "../dist/client.js";
import { budgetMonthKey, BUDGET_NEURONS} from "../dist/budget.js";
import { DEAD_MODELS_KV_KEY } from "../dist/deadModels.js";
import { AI_LOCALES, localeDirective } from "../dist/prompts.js";
import { sseStream } from "./sse.mjs";

function memKv(seed = {}) {
const m = new Map(Object.entries(seed));
return { get: async (k) => (m.has(k)? m.get(k): null), put: async (k, v) => { m.set(k, v);}};
}

function fakeBinding(captured, chunks) {
return {
run: async (model, input) => {
captured.model = model;
captured.input = input;
return sseStream(chunks);
},
};
}

const SYSTEM = [
{ text: "你是命理師。"},
{ text: "請全程使用繁體中文(香港用語)撰寫。"},
];
const MSGS = [{ role: "user", content: "寫兩句。"}];

// —— 語言指令被前置到 user 消息 ——
test("workers-ai:语言指令前置到首条 user 消息,system 保留", async () => {
const captured = {};
const kv = memKv();
const binding = fakeBinding(captured, [
{ response: "甲", usage: { neurons: 0.5}},
{ response: "乙", usage: { neurons: 1.2}},
]);
const stream = chatStream(
{ kind: "chat", system: SYSTEM, messages: MSGS, maxTokens: 100},
{ provider: "workers-ai", aiBinding: { ai: binding, kv}},
);
const got = [];
stream.on("text", (d) => got.push(d));
const final = await stream.finalMessage();
assert.equal(final.text, "甲乙");
assert.equal(final.neurons, 1.2);
assert.deepEqual(got, ["甲", "乙"]);
// 首條 user 消息以語言指令開頭
const sentMsgs = captured.input.messages;
assert.ok(sentMsgs[0].role === "system", "首条应为 system");
assert.ok(sentMsgs[1].content.startsWith(""), "语言指令应前置到 user 消息");
assert.ok(sentMsgs[1].content.includes("寫兩句。"));
// system 塊原樣保留(含指令,雙保險)
assert.ok(sentMsgs[0].content.includes(""));
// 預算已記賬
const total = Number(await kv.get(budgetMonthKey()));
assert.equal(total, 1.2);
});

// —— 每種語言嘅指令都要送到 user 消息(2027-01-02:日、韓漏咗,韓文報告成篇簡體) ——
for (const locale of AI_LOCALES) {
  test(`workers-ai:${locale} 語言指令前置到首條 user 消息`, async () => {
    const captured = {};
    const stream = chatStream(
      { kind: "report", system: [{ text: "人設" }, { text: localeDirective(locale) }], messages: MSGS, maxTokens: 100 },
      { provider: "workers-ai", aiBinding: { ai: fakeBinding(captured, [{ response: "a", usage: { neurons: 1 } }]), kv: memKv() } },
    );
    await stream.finalMessage();
    const user = captured.input.messages[1].content;
    assert.ok(user.startsWith(localeDirective(locale)), "開頭要有語言指令");
    assert.equal(user.endsWith(localeDirective(locale)), locale === "ja" || locale === "ko", "日、韓收尾再講一次;其餘語言 prompt 不變");
  });
}

// —— 無 binding 時給明確報錯 ——
test("workers-ai:无 binding 抛明确错误(含指引)", () => {
assert.throws(
() => chatStream({ kind: "chat", system: SYSTEM, messages: MSGS, maxTokens: 100}, { provider: "workers-ai"}),
/binding 未配置/,
);
});

test("workers-ai:无 KV 时抛明确错误(预算守卫 fail-closed)", () => {
const captured = {};
assert.throws(
() => chatStream(
{ kind: "chat", system: SYSTEM, messages: MSGS, maxTokens: 100},
{ provider: "workers-ai", aiBinding: { ai: fakeBinding(captured, [])}},
),
/AI_BUDGET_KV 未配置/,
);
});

// —— 超預算時不調用 binding,直接拋 ——
test("workers-ai:超预算时拒绝且不调用模型", async () => {
const kv = memKv({ [budgetMonthKey()]: String(BUDGET_NEURONS)});
let called = false;
const binding = { run: async () => { called = true;}};
const stream = chatStream(
{ kind: "chat", system: SYSTEM, messages: MSGS, maxTokens: 100},
{ provider: "workers-ai", aiBinding: { ai: binding, kv}},
);
await assert.rejects(stream.finalMessage(), /AI_BUDGET_EXCEEDED/);
assert.equal(called, false);
});

// —— 非流式 chatComplete 同樣走預算 ——
test("workers-ai:chatComplete 返回文本并记账", async () => {
const kv = memKv();
const binding = {
run: async (model, input) => {
assert.ok(input.messages[1].content.startsWith(""));
return { response: "好", usage: { prompt_tokens: 10, completion_tokens: 5, neurons: 0.8}};
},
};
const { chatComplete: cc} = await import("../dist/client.js");
const r = await cc(
{ kind: "chat", system: SYSTEM, messages: MSGS, maxTokens: 100},
{ provider: "workers-ai", aiBinding: { ai: binding, kv}},
);
assert.equal(r.text, "好");
assert.equal(r.usage.neurons, 0.8);
assert.equal(Number(await kv.get(budgetMonthKey())), 0.8);
});

// —— v3:decode params 隨請求傳給 Workers AI ——
test("workers-ai:chatComplete 传入 decode baseline(temp 0.7/top_p 0.9/rep 1.1)", async () => {
const captured = {};
const binding = { run: async (model, input) => { captured.input = input; return { response: "好", usage: { neurons: 0.1}};}};
const kv = memKv();
const { chatComplete: cc} = await import("../dist/client.js");
await cc(
{ kind: "report", system: SYSTEM, messages: MSGS, maxTokens: 100},
{ provider: "workers-ai", aiBinding: { ai: binding, kv}},
);
assert.equal(captured.input.temperature, 0.7);
assert.equal(captured.input.top_p, 0.9);
assert.equal(captured.input.repetition_penalty, 1.1);
assert.equal(captured.input.stream, undefined);
});

test("workers-ai:stream 传入 decode params,env 可覆盖", async () => {
const captured = {};
const binding = fakeBinding(captured, [{ response: "好"}]);
const kv = memKv();
process.env.AI_TEMPERATURE = "0.85";
try {
const stream = chatStream(
{ kind: "chat", system: SYSTEM, messages: MSGS, maxTokens: 100},
{ provider: "workers-ai", aiBinding: { ai: binding, kv}},
);
let text = "";
stream.on("text", (d) => { text += d;});
await stream.finalMessage();
assert.equal(text, "好");
assert.equal(captured.input.temperature, 0.85);
assert.equal(captured.input.top_p, 0.9);
assert.equal(captured.input.repetition_penalty, 1.1);
assert.equal(captured.input.stream, true);
} finally {
delete process.env.AI_TEMPERATURE;
}
});

// —— 新模型回 OpenAI 式 choices:只出正文;冇報 neurons 就按 token 高估入賬 ——
const ask = (model, ai, kv) => chatStream({ kind: "chat", system: SYSTEM, messages: MSGS, maxTokens: 100 }, { provider: "workers-ai", model, aiBinding: { ai, kv } });

test("workers-ai:choices 式串流只出正文,用量照計", async () => {
  const captured = {}, kv = memKv();
  const ai = fakeBinding(captured, [
    { choices: [{ delta: { reasoning_content: "諗緊" } }] },
    { choices: [{ delta: { content: "甲" } }] },
    { choices: [{ delta: { content: "乙" } }], usage: { prompt_tokens: 600, completion_tokens: 400, total_tokens: 1000 } },
  ]);
  const r = await ask("@cf/openai/gpt-oss-20b", ai, kv).finalMessage();
  assert.equal(r.text, "甲乙");
  assert.ok(captured.input.max_tokens > 1000, "思考型模型要多留位");
  assert.ok(Math.abs(Number(await kv.get(budgetMonthKey())) - 454.5) < 0.1);
});

test("workers-ai:只有思考冇正文 → 真實錯誤,用量仍入賬", async () => {
  const kv = memKv();
  const ai = fakeBinding({}, [{ choices: [{ delta: { reasoning_content: "諗到撞頂" } }], usage: { neurons: 7 } }]);
  await assert.rejects(ask("@cf/v/thinker", ai, kv).finalMessage(), /@cf\/v\/thinker 沒有輸出正文/);
  assert.equal(Number(await kv.get(budgetMonthKey())), 7);
});

test("workers-ai:非流式 choices 亦讀到", async () => {
  const ai = { run: async () => ({ choices: [{ message: { content: "丙", reasoning_content: "x" } }], usage: { neurons: 1 } }) };
  const r = await chatComplete({ kind: "chat", system: SYSTEM, messages: MSGS, maxTokens: 100 }, { provider: "workers-ai", model: "@cf/v/m", aiBinding: { ai, kv: memKv() } });
  assert.equal(r.text, "丙");
});

test("workers-ai:本站帳戶跑不到的模型登記下架,真實錯誤照拋;一般故障不登記", async () => {
  const kv = memKv();
  const fail = (msg) => ({ run: async () => { throw new Error(msg); } });
  const req = { kind: "chat", system: SYSTEM, messages: MSGS, maxTokens: 100 };
  await assert.rejects(chatComplete(req, { provider: "workers-ai", model: "@cf/v/locked", aiBinding: { ai: fail("5018: This account is not allowed to access @cf/v/locked."), kv } }), /5018: This account/);
  await assert.rejects(ask("@cf/v/gone", fail("5007: No such model @cf/v/gone"), kv).finalMessage(), /5007/);
  await assert.rejects(ask("@cf/v/busy", fail("3040: Capacity temporarily exceeded"), kv).finalMessage(), /3040/);
  assert.deepEqual(Object.keys(JSON.parse(await kv.get(DEAD_MODELS_KV_KEY))["workers-ai"]), ["@cf/v/locked", "@cf/v/gone"]);
});
