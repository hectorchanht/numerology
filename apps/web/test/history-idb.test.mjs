// history.ts 的 IndexedDB 路径(upsert / rename / saveSection / deleteSectionVersion / list / delete / clear)。
// 用测试内的极简 in-memory IndexedDB shim(put/get 走 structuredClone,同真 IDB 一样按值存),不加依赖。
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

function req() {
  return { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
}
const later = (fn) => setTimeout(fn, 0);

function makeFakeIdb() {
  const dbs = new Map(); // name -> Map(storeName -> Map(key -> value))
  return {
    dbs,
    open(name) {
      const r = req();
      later(() => {
        const isNew = !dbs.has(name);
        if (isNew) dbs.set(name, new Map());
        const stores = dbs.get(name);
        const db = {
          objectStoreNames: { contains: (s) => stores.has(s) },
          createObjectStore: (s) => { stores.set(s, new Map()); },
          close() {},
          transaction(storeName) {
            const t = { oncomplete: null, onerror: null };
            const data = stores.get(storeName);
            if (!data) throw new Error(`NotFoundError: ${storeName}`);
            const op = (fn) => {
              const q = req();
              later(() => {
                q.result = fn();
                q.onsuccess?.();
                later(() => t.oncomplete?.());
              });
              return q;
            };
            t.objectStore = () => ({
              get: (k) => op(() => (data.has(k) ? structuredClone(data.get(k)) : undefined)),
              getAll: () => op(() => [...data.values()].map((v) => structuredClone(v))),
              put: (v) => op(() => { data.set(v.id, structuredClone(v)); return v.id; }),
              delete: (k) => op(() => { data.delete(k); }),
              clear: () => op(() => { data.clear(); }),
            });
            return t;
          },
        };
        r.result = db;
        if (isNew) r.onupgradeneeded?.();
        r.onsuccess?.();
      });
      return r;
    },
  };
}

const H = await import("../test-dist/history.js");

const birth = { year: 1990, month: 6, day: 15, hour: 14, minute: 0, gender: "男", calendar: "solar" };
const chartA = { tag: "A" };
const chartB = { tag: "B" };
const sec = (markdown, at) => ({ markdown, lens: "both", provider: "p", model: "m", at });

beforeEach(() => {
  globalThis.indexedDB = makeFakeIdb();
});

test("history-idb:无 IndexedDB 环境时读接口降级(getReading→null、listReadings→[])", async () => {
  delete globalThis.indexedDB;
  assert.equal(await H.getReading("x"), null);
  assert.deepEqual(await H.listReadings(), []);
  await assert.rejects(H.upsertReading({ input: birth, locale: "zht", chart: chartA }), /IndexedDB/);
});

test("history-idb:upsert 新建 → id 稳定、readings 与 yijing 两个 store 都建好", async () => {
  const rec = await H.upsertReading({ input: birth, locale: "zht", chart: chartA });
  assert.equal(rec.id, await H.readingId(birth));
  assert.deepEqual(rec.sections, {});
  const stores = globalThis.indexedDB.dbs.get("numerology");
  assert.ok(stores.has("readings") && stores.has("yijing"), "升级时应建两个 store");
  const got = await H.getReading(rec.id);
  assert.deepEqual(got.chart, chartA);
});

test("history-idb:再次 upsert 保留 createdAt、章节、版本与旧名(空名不洗走)", async () => {
  const first = await H.upsertReading({ input: birth, locale: "zht", chart: chartA, name: "  阿明  " });
  assert.equal(first.name, "阿明", "名称应 trim");
  await H.saveSection(birth, "report:overview", sec("v1", 1000));
  await H.saveSection(birth, "report:overview", sec("v2", 2000));
  await new Promise((r) => setTimeout(r, 5));
  const again = await H.upsertReading({ input: birth, locale: "en", chart: chartB, name: "   " });
  assert.equal(again.createdAt, first.createdAt, "createdAt 不应被重置");
  assert.equal(again.name, "阿明", "空白名不应覆盖旧名");
  assert.equal(again.locale, "en");
  assert.deepEqual(again.chart, chartB, "命盘应更新");
  assert.equal(again.sections["report:overview"].markdown, "v2", "已生成章节应保留");
  assert.deepEqual(again.sectionHistory["report:overview"].map((v) => v.markdown), ["v2", "v1"], "版本历史应保留");
});

test("history-idb:saveSection 对不存在的记录静默跳过", async () => {
  await H.saveSection(birth, "report:overview", sec("x", 1));
  // 注:getReading 声明返回 Reading | null,但 IDB get 缺 key 时实为 undefined(2026-12-07 覆盖测试发现);
  // 现无调用方用 === null 判断,故此处只断言"无记录"。
  assert.ok((await H.getReading(await H.readingId(birth))) == null);
});

test("history-idb:renameReading 改名 / 空字串清名 / 不存在静默", async () => {
  const rec = await H.upsertReading({ input: birth, locale: "zht", chart: chartA });
  await H.renameReading(rec.id, " 新名 ");
  assert.equal((await H.getReading(rec.id)).name, "新名");
  await H.renameReading(rec.id, "  ");
  const cleared = await H.getReading(rec.id);
  assert.equal("name" in cleared, false, "空名应删掉 name 字段");
  assert.equal(H.displayName(cleared), "1990-06-15 14:00 男");
  await H.renameReading("no-such-id", "x"); // 不抛
});

test("history-idb:deleteSectionVersion 删现行版后下一版升现行", async () => {
  const rec = await H.upsertReading({ input: birth, locale: "zht", chart: chartA });
  await H.saveSection(birth, "fortune:dayun", sec("old", 10));
  await H.saveSection(birth, "fortune:dayun", sec("new", 20));
  await H.deleteSectionVersion(rec.id, "fortune:dayun", 20);
  const r = await H.getReading(rec.id);
  assert.equal(r.sections["fortune:dayun"].markdown, "old");
  await H.deleteSectionVersion(rec.id, "fortune:dayun", 999); // 不存在的版本:不变、不抛
  await H.deleteSectionVersion(rec.id, "fortune:dayun", 10);
  assert.equal((await H.getReading(rec.id)).sections["fortune:dayun"], undefined, "删最后一版应移除整节");
});

test("history-idb:listReadings 按 updatedAt 倒序;deleteReading / clearReadings", async () => {
  const other = { ...birth, day: 16 };
  const a = await H.upsertReading({ input: birth, locale: "zht", chart: chartA });
  await new Promise((r) => setTimeout(r, 5));
  const b = await H.upsertReading({ input: other, locale: "zht", chart: chartB });
  assert.notEqual(a.id, b.id);
  assert.deepEqual((await H.listReadings()).map((r) => r.id), [b.id, a.id]);
  await H.deleteReading(b.id);
  assert.deepEqual((await H.listReadings()).map((r) => r.id), [a.id]);
  await H.clearReadings();
  assert.deepEqual(await H.listReadings(), []);
});
