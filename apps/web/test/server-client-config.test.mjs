// 設定邊界:Cloudflare binding、Mac Access headers、本地 .env 載入、瀏覽器 BYOK 設定、AI Chat 跳轉、導航連結。
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadLib, setCf, clearCf } from "./helpers/loadRoute.mjs";
import { aiRequestParts, loadAi, saveAi, AI_SETTINGS_EVENT } from "../test-dist/aiSettings.js";
import { ensureEnv } from "../test-dist/env.js";
import { STRINGS } from "../test-dist/i18n.js";
import { YIJING_STRINGS } from "../test-dist/yijingStrings.js";

const { getServerAiBindings, getMacLlmAccessHeaders, getWaitUntil } = await loadLib("aiBinding");
const chat = await loadLib("chatJump");
const { SUB_LINKS, SUB_GROUPS, CASTING_TABS, STUDY_TABS } = await loadLib("navGroups");
const ID = "AI_MAC_LLM_ACCESS_CLIENT_ID", SEC = "AI_MAC_LLM_ACCESS_CLIENT_SECRET";
const headers = (id, secret) => ({ "CF-Access-Client-Id": id, "CF-Access-Client-Secret": secret });

const clean = () => { clearCf(); delete process.env[ID]; delete process.env[SEC]; delete globalThis.window; };
beforeEach(clean);
afterEach(clean);

test("aiBinding:非 Cloudflare 環境全部安全返回空值", () => {
  assert.equal(getServerAiBindings(), null);
  assert.equal(getMacLlmAccessHeaders(), undefined);
  assert.equal(getWaitUntil(), null);
});

test("aiBinding:無 AI binding → null;有 AI 無 KV → kv 為 null", () => {
  setCf({ kv: {} });
  assert.equal(getServerAiBindings(), null);
  const ai = {};
  setCf({ ai });
  assert.deepEqual(getServerAiBindings(), { ai, kv: null });
});

test("Mac Access headers:id 與 secret 缺一不發;Pages env 優先於 process.env", () => {
  setCf({ env: { [ID]: "cf-id" } });
  assert.equal(getMacLlmAccessHeaders(), undefined);
  process.env[ID] = "pe-id";
  assert.equal(getMacLlmAccessHeaders(), undefined);
  process.env[SEC] = "pe-sec";
  assert.deepEqual(getMacLlmAccessHeaders(), headers("pe-id", "pe-sec"));
  setCf({ env: { [ID]: "cf-id", [SEC]: "cf-sec" } });
  assert.deepEqual(getMacLlmAccessHeaders(), headers("cf-id", "cf-sec"));
});

test("getWaitUntil:保持 this 綁定(Workers 脫離 ctx 調用會 Illegal invocation)", () => {
  const ctx = { got: [], waitUntil(p) { this.got.push(p); } };
  globalThis.__testCf = { env: {}, ctx };
  const p = Promise.resolve();
  getWaitUntil()(p);
  assert.deepEqual(ctx.got, [p]);
});

test("ensureEnv:讀 cwd 與上兩層 .env,近者優先,已設變量不覆蓋,只載入一次", async () => {
  const root = mkdtempSync(join(tmpdir(), "num-env-"));
  const app = join(root, "apps", "web");
  mkdirSync(app, { recursive: true });
  writeFileSync(join(app, ".env"), "NUMTEST_A=app\nNUMTEST_SET=file\n");
  writeFileSync(join(root, ".env"), "NUMTEST_A=root\nexport NUMTEST_B=\"root b\"\n# NUMTEST_C=x\n");
  const cwd = process.cwd();
  process.env.NUMTEST_SET = "platform";
  try {
    process.chdir(app);
    await ensureEnv();
    const { NUMTEST_A, NUMTEST_B, NUMTEST_C, NUMTEST_SET } = process.env;
    assert.deepEqual([NUMTEST_A, NUMTEST_B, NUMTEST_C, NUMTEST_SET], ["app", "root b", undefined, "platform"]);
    delete process.env.NUMTEST_A;
    await ensureEnv();
    assert.equal(process.env.NUMTEST_A, undefined);
  } finally {
    process.chdir(cwd);
    for (const k of ["A", "B", "SET"]) delete process.env[`NUMTEST_${k}`];
    rmSync(root, { recursive: true, force: true });
  }
});

function browser() {
  const m = new Map(), events = [];
  globalThis.window = {
    localStorage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) },
    dispatchEvent: (e) => events.push(e.type),
  };
  return { m, events };
}

test("BYOK 設定:存後讀回並廣播;舊 apiKey 欄不再落盤", () => {
  const { m, events } = browser();
  const s = { provider: "groq", keys: { groq: "g-1" }, model: "m", baseURL: "", systemPrompt: "" };
  saveAi({ ...s, apiKey: "legacy" });
  assert.deepEqual(events, [AI_SETTINGS_EVENT]);
  assert.ok(![...m.values()].join().includes("legacy"));
  assert.deepEqual(loadAi(), s);
});

test("BYOK 設定:只送當前 provider 的 key,絕不頂替;空欄省略", () => {
  browser();
  const base = { provider: "gemini", keys: { groq: "g-1" }, model: " ", baseURL: "", systemPrompt: "" };
  saveAi(base);
  assert.deepEqual(aiRequestParts(), { ai: { provider: "gemini" } });
  saveAi({ ...base, keys: { groq: "g-1", gemini: " x " }, model: " m ", baseURL: " https://a.test ", systemPrompt: " 嚴師 " });
  assert.deepEqual(aiRequestParts(), { ai: { provider: "gemini", apiKey: "x", model: "m", baseURL: "https://a.test" }, systemPrompt: "嚴師" });
});

test("BYOK 設定:localStorage 損壞或被封 → 回預設,不拋錯", () => {
  const def = loadAi();
  const { m } = browser();
  saveAi(def);
  for (const k of m.keys()) m.set(k, "{壞");
  assert.deepEqual(loadAi(), def);
  globalThis.window = { get localStorage() { throw new Error("SecurityError"); } };
  assert.deepEqual(loadAi(), def);
  saveAi(def);
});

test("chatJump:問題一次性取走,空白不觸發,退訂後不再通知", () => {
  let hits = 0;
  const off = chat.onChatAskRequest(() => hits++);
  chat.requestChatAsk("  ");
  assert.deepEqual([hits, chat.takePendingChatAsk()], [0, null]);
  chat.requestChatAsk(" 何謂調候 ");
  assert.deepEqual([hits, chat.takePendingChatAsk(), chat.takePendingChatAsk()], [1, "何謂調候", null]);
  off();
  chat.requestChatAsk("再問");
  assert.equal(hits, 1);
  assert.equal(chat.takePendingChatAsk(), "再問");
});

test("導航:每條工具連結都有對應頁面與三語標籤,無重複;分頁 strip 不為空", () => {
  const APP = join(dirname(fileURLToPath(import.meta.url)), "..", "app");
  const label = (id, loc) => YIJING_STRINGS[id]?.[loc] ?? STRINGS[loc][id];
  for (const { href, id } of SUB_LINKS) {
    assert.ok(existsSync(join(APP, href, "page.tsx")), `${href} 無頁面`);
    for (const loc of ["zht", "zhs", "en"]) assert.ok(label(id, loc), `${id} 缺 ${loc}`);
  }
  for (const g of SUB_GROUPS) if (g.labelId) assert.ok(label(g.labelId, "zht"), g.labelId);
  assert.equal(new Set(SUB_LINKS.map((l) => l.href)).size, SUB_LINKS.length);
  assert.equal(CASTING_TABS.length, 3);
  assert.ok(STUDY_TABS.length > 0);
});
