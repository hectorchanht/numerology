// POST /api/yijing/interpret、/api/yijing/liuyao-interpret、/api/explain
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { loadLib } from "./helpers/loadRoute.mjs";
import { LINES, TEXT, env, call, use, promptOf, setup, sharedStateTests, cacheTests, guardTests, macThinkingTests, batchedChunkTest } from "./helpers/aiRouteSuite.mjs";

const GUA = { hexagram: 1, lines: LINES };
const LIUYAO = { lines: LINES, date: "2026-12-21" };
setup("yijing/interpret", "yijing/liuyao-interpret", "explain");
cacheTests("yijing/interpret", GUA);
guardTests("yijing/interpret", GUA);
cacheTests("yijing/liuyao-interpret", LIUYAO);
guardTests("yijing/liuyao-interpret", LIUYAO);
sharedStateTests("explain", { text: "用神有力" });
guardTests("explain", { text: "用神有力" });
macThinkingTests("yijing/interpret", GUA);
macThinkingTests("yijing/liuyao-interpret", LIUYAO);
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

test("explain:首次生成入 KV,再問 cached;zhs 輸出鎖簡體;釋義另外返", async () => {
  const first = await (await call("explain", { text: "用神有力" })).json();
  assert.equal(first.answer, TEXT);
  assert.deepEqual(first.facts.map((f) => f.term), ["用神"]);
  assert.deepEqual(await (await call("explain", { text: " 用神有力 " })).json(), { ...first, cached: true });
  assert.equal(env.ai.calls.length, 1);
  const zhs = await (await call("explain", { text: "用神有力", locale: "zhs" })).json();
  assert.equal(zhs.answer, "结论先行。这是测试回答。");
  assert.deepEqual(await (await call("explain", { text: "今日天氣" })).json(), { answer: TEXT });
});

test("BUG explain:用戶輸入過短/過長應為 400,現回 424", { todo: "http.ts VALIDATION_RE 不認這兩句訊息" }, async () => {
  assert.equal((await call("explain", { text: "用" })).status, 400);
  assert.equal((await call("explain", { text: "長".repeat(41) })).status, 400);
});

test("explain:用戶揀 provider/模型/key → 真係打去嗰間,唔會強制用 workers-ai;同預設唔共用緩存,key 唔入 KV", async () => {
  // OpenAI SDK 喺 node 唔經 globalThis.fetch → 用本機 server 做 custom 嘅內建端點,零外網。
  const hits = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d)).on("end", () => {
      hits.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(raw) });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "自選模型回答。" } }] }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    process.env.AI_BASE_URL = `http://127.0.0.1:${server.address().port}/v1`;
    const ai = { provider: "custom", apiKey: "sk-user", model: "x/y:free" };
    await call("explain", { text: "用神有力" }); // 預設先入緩存
    assert.equal(env.ai.calls.length, 1);
    const res = await call("explain", { text: "用神有力", ai, systemPrompt: "扮海盜" });
    assert.deepEqual(await res.json(), { answer: "自選模型回答。" });
    assert.equal(env.ai.calls.length, 1, "唔應該再用 workers-ai");
    assert.equal(hits.length, 1);
    assert.equal(hits[0].url, "/v1/chat/completions");
    assert.equal(hits[0].auth, "Bearer sk-user");
    assert.equal(hits[0].body.model, "x/y:free");
    assert.doesNotMatch(JSON.stringify(hits[0].body), /扮海盜/);
    assert.deepEqual(await (await call("explain", { text: "用神有力", ai })).json(), { answer: "自選模型回答。", cached: true });
    const again = await (await call("explain", { text: "用神有力" })).json();
    assert.deepEqual([again.answer, again.cached], [TEXT, true]);
    assert.ok(![...env.kv.m.entries()].flat().join().includes("sk-user"));
  } finally {
    delete process.env.AI_BASE_URL;
    server.close();
    server.closeAllConnections();
  }
});

test("explain:工具列送出用戶 AI 設定,並喺答案旁顯示可換嘅 provider / 模型", () => {
  const bar = readFileSync(new URL("../components/SelectionToolbar.tsx", import.meta.url), "utf8");
  assert.match(bar, /ai: aiRequestParts\(\)\.ai/);
  assert.match(bar, /<AiModelNote/);
});

test("explain:Mac 推理模型 → 思考分流,只留答案;諗到撞頂冇答案 → 報錯而唔係顯示思考", async () => {
  const { explainAi, explainAnswer, explainMaxTokens } = await loadLib("explain");
  const mac = explainAi({ ai: { provider: "mac-llm", model: "qwen3:30b" } });
  assert.equal(mac.captureThinking, true);
  assert.ok(explainMaxTokens(mac) > explainMaxTokens(explainAi({})));
  assert.equal(explainAi({ ai: { provider: "glm" } }).captureThinking, undefined);
  assert.equal(explainAnswer("<think>用戶要求解釋…</think>\n用神即係…"), "用神即係…");
  assert.equal(explainAnswer(" 冇思考 "), "冇思考");
  assert.throws(() => explainAnswer("<think>首先,用戶要求…"), /未能/);
});

test("explain route 用埋以上三個 helper", () => {
  const route = readFileSync(new URL("../app/api/explain/route.ts", import.meta.url), "utf8");
  assert.match(route, /maxTokens: explainMaxTokens\(ai\)/);
  assert.match(route, /explainAnswer\(answer\)/);
});

test("explain:揀中嘅就係術語 → 免費模型唔使出場,五種語言都直接用釋義答", async () => {
  const ask = async (text, locale, ai) => (await call("explain", { text, locale, ai, fresh: true })).json();
  for (const [text, locale, fact, ai] of [
    ["偏印", "zht", /生日主而陰陽相同的十神/],
    ["偏印", "zhs", /生日主而阴阳相同的十神/],
    ["偏印", "en", /nourishes Day Master with same polarity/],
    ["Indirect Resource", "en", /nourishes Day Master with same polarity/],
    ["偏印", "ja", /日主を生じ、陰陽が同じ/],
    ["偏印", "ko", /일간을 생하면서 음양이 같은/],
    ["편인", "ko", /일간을 생하면서 음양이 같은/],
    ["偏印", "ja", /日主を生じ/, { provider: "workers-ai", model: "@cf/x/y" }],
  ]) {
    const d = await ask(text, locale, ai);
    assert.match(d.answer, fact, `${locale} ${text}`);
    assert.equal(d.source, "glossary");
  }
  assert.equal(env.ai.calls.length, 0);
  assert.equal(env.kv.keys("explain:").length, 0);
});

test("explain:句中有術語 → 釋義入 prompt;冇術語就唔亂加;各種寫法都認得", async () => {
  const { findEntries } = await loadLib("explainGlossary");
  await call("explain", { text: "偏印太旺怎麼辦", locale: "zht" });
  assert.match(promptOf(), /已在答案上方看到[^]*- 偏印: 生日主而陰陽相同/);
  await call("explain", { text: "편인이 강하면", locale: "ko" });
  assert.match(promptOf(), /- 편인\(偏印\): .*일간/);
  await call("explain", { text: "今日天氣", locale: "zht" });
  assert.doesNotMatch(promptOf(), /術語表/);

  const names = async (text, locale) => (await findEntries(text, locale)).entries.map((g) => g.term);
  for (const [text, locale] of [["伤官", "zhs"], ["伤官", "en"], ["Hurting Officer", "en"], ["傷官", "ja"], ["상관", "ko"], ["상관은", "ko"], ["상관(傷官)", "ko"]])
    assert.deepEqual(await names(text, locale), ["傷官"], `${locale} ${text}`);
  assert.deepEqual(await names("官禄宮", "ja"), ["官祿"]);
  assert.deepEqual((await names("食神生財,七殺有制", "zht")).sort(), ["七殺", "食神"]);
  for (const [text, locale] of [["場合によって", "ja"], ["今日天氣", "zht"], ["friendship matters", "en"], ["오늘의 날씨", "ko"]])
    assert.deepEqual(await names(text, locale), [], `${locale} ${text}`);
});

test("explain:自選 provider 照用佢,釋義一齊交過去", async () => {
  const { usesSiteModel } = await loadLib("explain");
  assert.equal(usesSiteModel({}), true);
  assert.equal(usesSiteModel({ ai: { provider: "workers-ai", model: "@cf/x/y" } }), true);
  assert.equal(usesSiteModel({ ai: { provider: "glm" } }), false);
  const bar = readFileSync(new URL("../components/SelectionToolbar.tsx", import.meta.url), "utf8");
  assert.match(bar, /function GlossaryNote[^]*select\.fromGlossary[^]*fromGlossary \? \(\s*<GlossaryNote \/>\s*\) : \(\s*<AiModelNote/, "術語表答案唔可以標做模型寫");
});

// 免費模型 2026-27 年實測寫過嘅錯句,同埋各語言嘅同類寫法
const WRONG = [
  ["zht", "偏印太旺怎麼辦", "偏印", "偏印是與日主陰陽相異的十神。", "多動手,少空想。"],
  ["zhs", "伤官很旺的人", "傷官", "伤官是生日主的力量。", "这种人点子多,常与上司争执。"],
  ["en", "too much Indirect Resource", "偏印", "It is produced by the Day Master.", "You may think a lot and act little."],
  ["ja", "傷官が強い人", "傷官", "傷官は日主（自分自身）を生む要素であり、反骨精神や創造性を象徴します。", "人生では組織のルールとぶつかりやすいです。"],
  ["ko", "편인이 강하면", "偏印", "편인은 일간이 생하는 별이에요.", "생각이 많고 실천이 적어질 수 있어요."],
];

test("explain:句中有術語 → 釋義原文喺 facts;模型講反生剋陰陽嘅句子唔會出街,舊緩存一樣", async () => {
  const { judgePhrase } = await import("../../../scripts/ai-explain-check.mjs");
  for (const [locale, text, term, wrong, good] of WRONG) {
    use(`${wrong} ${good}`);
    for (const cached of [undefined, true]) {
      const d = await (await call("explain", { text, locale })).json();
      assert.equal(d.answer, good, `${locale} ${cached}`);
      assert.equal(d.cached, cached);
      assert.match(d.facts[0].text, /日主|Day Master|일간/);
      assert.equal(judgePhrase(d, term, locale, /./), "");
      assert.equal(judgePhrase({ ...d, answer: wrong }, term, locale, /./), "relation reversed", `實測腳本要捉到 ${locale}`);
      assert.equal(judgePhrase({ answer: good }, term, locale, /./), "glossary entry not shown");
    }
    assert.equal(env.ai.calls.length, 1);

    use(wrong);
    const only = await (await call("explain", { text, locale })).json();
    assert.equal(only.source, "glossary", `${locale} 一句都唔剩 → 淨係釋義`);
    assert.match(only.answer, /日主|Day Master|일간/);
  }
});

test("explain:免費模型實測寫過嘅錯句全部刪走,講生活嘅句子留低", async () => {
  const { dropStructure } = await loadLib("explainGuard");
  for (const [locale, wrong] of [
    ["zhs", "伤官指的是日元所生且阴阳相反的十神,比如甲木日生辛金就是伤官。"],
    ["zht", "「偏印」指的是主星和身宮同性質的神煞之一,影響人的學問與專長。"],
    ["zht", "因為牛年和魚年都是陰,生肖屬土。"],
    ["en", "This happens when your supportive resources are of the same element as yourself. It shares your same polarity."],
    ["ja", "「傷官」とは、日柱（自分）と同じ陰陽だが、相反する五行の要素を持つ星のことです。"],
    ["ko", "편인은 일간이 태어나면서 음양이 같은 십성을 의미해요."],
  ])
    assert.equal(dropStructure(wrong, locale), "", wrong);
  for (const [locale, good] of [
    ["zht", "人生中常有新點子。先做一件小事,再想下一步。"],
    ["en", "You may overthink. Pick one small step today."],
    ["ja", "学生のころから一人で考えるのが好きです。自分自身のペースを大切に。"],
    ["ko", "생활 속에서 생각이 많아요. 주변의 지지를 받아 작은 일부터 해 보세요."],
  ])
    assert.equal(dropStructure(good, locale), good);
  // 重新定義術語 → 刪;講成個選中句子 → 留
  for (const [locale, term, wrong, good] of [
    ["zht", "偏印", "「偏印」指的是一種偏財運。", "「偏印太旺」就是指想得多、做得少。"],
    ["en", "Indirect Resource", "Indirect Resource refers to hidden income.", "\"Too much Indirect Resource\" means you may overthink."],
    ["ja", "傷官", "傷官とは、情に厚い星です。", "「傷官が強い人」とは、独自の考えを持つ人です。"],
    ["ko", "편인(偏印)", "편인은 재물의 별이에요.", "편인이 강하면 생각이 많아요."],
  ])
    assert.equal(dropStructure(`${wrong} ${good}`, locale, [term]), good, locale);
});

test("explain:釋義冇講五行陰陽,模型嘅答案原樣返", async () => {
  const line = "變卦由陰陽轉換而來。";
  use(line);
  assert.equal((await (await call("explain", { text: "變卦怎麼看" })).json()).answer, line);
});

test("explain:工具列喺模型答案上面顯示釋義原文", () => {
  const bar = readFileSync(new URL("../components/SelectionToolbar.tsx", import.meta.url), "utf8");
  assert.match(bar, /facts\.map\([^]*\{f\.text\}[^]*<GlossaryNote \/>[^]*<ReactMarkdown/);
  assert.match(bar, /shift\(\{[^}]*crossAxis: true/, "卡片頂(釋義)唔可以出咗螢幕");
});
