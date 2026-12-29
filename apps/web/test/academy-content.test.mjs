// 學院課程資料的結構完整性 + 進度儲存。
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { loadFile } from "./helpers/loadRoute.mjs";

const A = await loadFile("app/yijing/academy/lessons.ts");
const L = A.ACADEMY_LESSONS;

test("課程:id 唯一、index 連續、卷存在,內容不空", () => {
  assert.equal(new Set(L.map((l) => l.id)).size, L.length);
  assert.deepEqual(L.map((l) => l.index).sort((a, b) => a - b), L.map((_, i) => i + 1));
  const tracks = new Set(A.ACADEMY_TRACKS.map((t) => t.id));
  for (const l of L) {
    assert.ok(tracks.has(l.track), `${l.id} 卷 ${l.track}`);
    assert.ok(l.title && l.sub && l.minutes > 0 && l.sections.length > 0, l.id);
    for (const s of l.sections) assert.ok(s.heading && s.body.length && s.body.every((p) => p.trim()), `${l.id} ${s.heading}`);
    if (l.widget) assert.ok((l.widgetAfter ?? 0) < l.sections.length, `${l.id} widgetAfter 越界,圖不會出現`);
  }
  for (const t of tracks) assert.ok(L.some((l) => l.track === t), `空卷 ${t}`);
});

test("小測:每題四個不同選項,答案索引有效,有解釋", () => {
  for (const l of L) {
    assert.ok(l.quiz.length > 0, `${l.id} 無小測`);
    for (const q of l.quiz) {
      assert.equal(new Set(q.options).size, 4, `${l.id}:${q.q}`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4, `${l.id}:${q.q}`);
      assert.ok(q.explain.trim(), `${l.id}:${q.q}`);
    }
  }
});

test("引文與出處:引文 id 唯一,連結為 https,工作紙檔案存在", () => {
  const refs = A.ACADEMY_QUOTE_REFS;
  assert.equal(new Set(refs.map((r) => r.id)).size, refs.length);
  for (const r of refs) assert.ok(r.quote && r.fullText && r.sourceLabel && r.url.startsWith("https://"), r.id);
  for (const l of L) {
    for (const s of l.sources) assert.ok(s.label && s.url.startsWith("https://"), `${l.id} ${s.url}`);
    for (const f of Object.values(l.worksheet ?? {})) assert.ok(existsSync(new URL(`../public${f}`, import.meta.url)), f);
  }
});

const saved = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
afterEach(() => (saved ? Object.defineProperty(globalThis, "localStorage", saved) : delete globalThis.localStorage));
const store = (value) => Object.defineProperty(globalThis, "localStorage", { value, configurable: true });

test("進度:存後讀回;損壞或被封 → 空進度,不拋錯", () => {
  const m = new Map();
  store({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) });
  const p = { basics: { done: true, best: 3, total: 4 } };
  A.saveProgress(p);
  assert.deepEqual(A.loadProgress(), p);
  for (const bad of ["{壞", "null", "7"]) {
    m.set(A.ACADEMY_PROGRESS_KEY, bad);
    assert.deepEqual(A.loadProgress(), {}, bad);
  }
  store({ getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("QuotaExceededError"); } });
  A.saveProgress(p);
  assert.deepEqual(A.loadProgress(), {});
});
