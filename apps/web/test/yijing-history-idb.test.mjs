// yijingHistory.ts 的 IndexedDB 路徑(save / get / list / delete / 事件)+ 梅花、奇門摘要重算。
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeFakeIdb } from "./helpers/fakeIdb.mjs";

const Y = await import("../test-dist/yijingHistory.js");
const H = await import("../test-dist/history.js");

beforeEach(() => {
  globalThis.indexedDB = makeFakeIdb();
  globalThis.window = new EventTarget();
});

const coin = (at) => ({ kind: "coin", at, question: "事業", lines: [9, 7, 7, 7, 7, 7] });

test("save → get 原樣取回,每次起卦獨立一條(不合併)", async () => {
  const a = await Y.saveYijingCast(coin(1));
  const b = await Y.saveYijingCast(coin(1));
  assert.notEqual(a.id, b.id);
  assert.deepEqual(await Y.getYijingCast(a.id), { ...coin(1), id: a.id });
  assert.equal((await Y.listYijingCasts()).length, 2);
});

test("list 按起卦時間倒序;delete 只刪指定一條", async () => {
  await Y.saveYijingCast(coin(10));
  const mid = await Y.saveYijingCast(coin(20));
  await Y.saveYijingCast(coin(30));
  assert.deepEqual((await Y.listYijingCasts()).map((r) => r.at), [30, 20, 10]);
  await Y.deleteYijingCast(mid.id);
  assert.deepEqual((await Y.listYijingCasts()).map((r) => r.at), [30, 10]);
});

test("save / delete 都觸發變更事件;退訂後不再收到", async () => {
  let n = 0;
  const off = Y.onYijingHistoryChanged(() => n++);
  const r = await Y.saveYijingCast(coin(1));
  await Y.deleteYijingCast(r.id);
  assert.equal(n, 2);
  off();
  await Y.saveYijingCast(coin(2));
  assert.equal(n, 2);
});

test("無 IndexedDB(私隱模式/SSR):讀取安全回空,寫入明確拋錯", async () => {
  delete globalThis.indexedDB;
  assert.deepEqual(await Y.listYijingCasts(), []);
  assert.equal(await Y.getYijingCast("x"), null);
  await assert.rejects(Y.saveYijingCast(coin(1)), /IndexedDB/);
});

test("與命盤歷史共用同一 DB:先開易經歷史,命盤歷史仍可讀寫(兩個 store 都要建)", async () => {
  await Y.saveYijingCast(coin(1));
  assert.deepEqual(await H.listReadings(), []);
  assert.equal((await Y.listYijingCasts()).length, 1);
});

test("奇門摘要:由 datetime 純函數重算,同輸入同結果;非奇門/壞 datetime → null", () => {
  const rec = { id: "q", kind: "qimen", at: 1, datetime: "2026-12-21T14:30" };
  const s = Y.summarizeQimenCast(rec);
  assert.ok(["陰遁", "陽遁", "阴遁", "阳遁", "陰", "陽"].includes(s.dun), s.dun);
  assert.ok(s.ju >= 1 && s.ju <= 9);
  assert.deepEqual(Y.summarizeQimenCast(rec), s);
  assert.equal(Y.summarizeQimenCast({ ...rec, datetime: "2026-12-21" }), null);
  assert.equal(Y.summarizeQimenCast({ ...rec, kind: "coin" }), null);
  assert.equal(Y.summarizeYijingCast(rec), null, "卦象摘要對奇門須安全回 null");
});
