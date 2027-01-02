// 改了 prompt 或餵入的事實,卻沒有加 PROMPT_VERSION → KV 緩存繼續派舊答案 90 日。
// 做法:固定命盤與時鐘,走真路由,對送往模型的全部訊息取 hash。
// 紅了怎辦:先在該 route 加版本號,再把失敗訊息印出的新 [版本, hash] 貼入 GOLDEN。
// iztro / lunar-javascript 升級令事實改變亦會紅,同樣應加版本。
process.env.TZ = "Asia/Hong_Kong"; // context.ts 有本地時區日期
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { LINES, env, call, promptOf, setup } from "./helpers/aiRouteSuite.mjs";

const INPUT = { year: 1986, month: 7, day: 1, hour: 23, minute: 30, gender: "女", longitude: 114.17, latitude: 22.3 };
const GOLDEN = {
  "report": ["report/v14", "ce824e35235b2fe8"],
  "fortune": ["fortune/v8", "7cb4ec4738d6b4f1"],
  "chat": ["chat/v4", "ab1fbe7e5cab383f"],
  "explain": ["explain/v3", "1377b58c032bdc72"],
  "yijing/interpret": ["yijing-interpret/v3", "dfc34d5f584d854b"],
  "yijing/liuyao-interpret": ["liuyao-interpret/v3", "7c87554173b86d78"],
};
const each = (key, values, rest) => values.map((v) => ({ ...rest, [key]: v }));
const CASES = {
  report: each("section", [undefined, "personality", "career", "wealth", "relationship", "health", "luck", "crosssystem", "advice"], { input: INPUT }),
  fortune: each("section", [undefined, "overview", "dayun", "review", "future", "rhythm", "action"], { input: INPUT }),
  chat: [{ input: INPUT, question: "事業如何" }],
  explain: [{ text: "用神有力" }],
  "yijing/interpret": [{ hexagram: 1, lines: LINES, question: "應否轉工" }],
  "yijing/liuyao-interpret": [{ lines: LINES, date: "2026-12-21", question: "應否轉工" }],
};
setup(...Object.keys(CASES));

for (const [name, bodies] of Object.entries(CASES)) {
  test(`prompt 版本:${name} 的 prompt 與版本號同步`, async () => {
    const version = /PROMPT_VERSION = "([^"]+)"/.exec(readFileSync(new URL(`../app/api/${name}/route.ts`, import.meta.url), "utf8"))[1];
    mock.timers.enable({ apis: ["Date"], now: new Date("2026-06-15T04:00:00Z") });
    const hash = createHash("sha256");
    try {
      for (const body of bodies) {
        // 三語只在整篇模式驗(分節共用同一套語言指令),省一半時間。
        for (const locale of body.section ? ["zht"] : ["zht", "zhs", "en"]) {
          const n = env.ai.calls.length;
          await (await call(name, { ...body, locale })).text();
          assert.equal(env.ai.calls.length, n + 1, "每次都要真正送出 prompt");
          hash.update(`${promptOf()}\0`);
        }
      }
    } finally {
      mock.timers.reset();
    }
    const now = [version, hash.digest("hex").slice(0, 16)];
    const [oldVersion, oldHash] = GOLDEN[name] ?? [];
    if (now[1] !== oldHash && version === oldVersion) assert.fail(`${name} 的 prompt 變了但仍是 ${version}:先加版本號,再更新 GOLDEN`);
    assert.deepEqual(now, GOLDEN[name], `更新 GOLDEN["${name}"] = ${JSON.stringify(now)}`);
  });
}
