import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createBusyRunner, busyProps, BusyIcon, Spinner } from "../test-dist/busy.js";

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
};

test("run 期間 key busy,完成後解除", async () => {
  const seen = [];
  const r = createBusyRunner((k) => seen.push([...k]));
  const d = deferred();
  const p = r.run("del:1", () => d.promise);
  assert.equal(r.has("del:1"), true);
  assert.deepEqual(seen.at(-1), ["del:1"]);
  d.resolve(42);
  assert.equal(await p, 42);
  assert.equal(r.has("del:1"), false);
  assert.deepEqual(seen.at(-1), []);
});

test("同 key 進行中再撳 → 唔會重複執行(防雙擊)", async () => {
  const r = createBusyRunner(() => {});
  const d = deferred();
  let calls = 0;
  const fn = () => (calls++, d.promise);
  const a = r.run("clear", fn);
  const b = r.run("clear", fn);
  // fn 喺 run 第一個 await 之前同步執行:第二下撳若冇被擋,calls 即刻變 2
  assert.equal(calls, 1);
  d.resolve("ok");
  assert.equal(await b, undefined);
  await a;
  // 完成之後可以再撳
  await r.run("clear", async () => "again");
  assert.equal(r.has("clear"), false);
});

test("失敗都會解除 busy(唔會永遠卡住)", async () => {
  const r = createBusyRunner(() => {});
  await assert.rejects(r.run("x", async () => { throw new Error("boom"); }), /boom/);
  assert.equal(r.has("x"), false);
});

test("唔同 key 互不阻擋", async () => {
  const r = createBusyRunner(() => {});
  const d = deferred();
  const a = r.run("del:1", () => d.promise);
  assert.equal(await r.run("del:2", async () => 2), 2);
  d.resolve();
  await a;
});

test("busyProps:busy → disabled + aria-busy", () => {
  assert.deepEqual(busyProps(true), { disabled: true, "aria-busy": true });
  assert.deepEqual(busyProps(false), { disabled: false, "aria-busy": false });
});

test("BusyIcon:busy 時以 spinner 取代 icon,否則保留原 icon", () => {
  const icon = createElement("svg", { className: "i" });
  const on = renderToStaticMarkup(createElement(BusyIcon, { busy: true, small: true }, icon));
  assert.match(on, /class="spinner sm"/);
  assert.doesNotMatch(on, /<svg/);
  const off = renderToStaticMarkup(createElement(BusyIcon, { busy: false }, icon));
  assert.match(off, /<svg class="i"/);
  assert.doesNotMatch(off, /spinner/);
  assert.match(renderToStaticMarkup(createElement(Spinner)), /^<span class="spinner" aria-hidden="true"><\/span>$/);
});
