// AI 文本流字形鎖(所有 AI 路由共用)與 React 以外的 DOM 字形鎖。
import { test } from "node:test";
import assert from "node:assert/strict";
import { lockTextStream, scriptLocker } from "../test-dist/script.js";
import { lockDocumentTitle, lockDomScript } from "../test-dist/scriptDom.js";

function source(chunks, fail) {
  const on = { text: [], error: [] };
  let runs = 0;
  return {
    aborted: 0,
    get runs() { return runs; },
    on(e, l) { on[e].push(l); },
    abort() { this.aborted++; },
    async finalMessage() {
      runs++;
      for (const c of chunks) on.text.forEach((l) => l(c));
      if (fail) { on.error.forEach((l) => l(fail)); throw fail; }
      return "done";
    },
  };
}
const collect = (s) => { const out = []; s.on("text", (d) => out.push(d)); return out; };

test("lockTextStream:任何切法都與整段轉換一致(詞組不被切開)", async () => {
  const lock = await scriptLocker("zht");
  const text = "头发干燥,皇后以后发财。\n## 面条与台风\n干支:甲子;里程、理发!尾巴没有标点";
  const want = lock(text);
  assert.notEqual(want, text);
  for (let size = 1; size <= text.length; size++) {
    const chunks = text.match(new RegExp(`[\\s\\S]{1,${size}}`, "g"));
    const s = lockTextStream(source(chunks), lock);
    const out = collect(s);
    await s.finalMessage();
    assert.equal(out.join(""), want, `每塊 ${size} 字`);
  }
});

test("lockTextStream:遇標點即出字(保持流式),尾巴在 finalMessage 完成前沖出", async () => {
  const s = lockTextStream(source(["甲", "乙,丙", "丁"]), (x) => `[${x}]`);
  const out = collect(s);
  assert.equal(await s.finalMessage(), "done");
  assert.deepEqual(out, ["[甲乙,]", "[丙丁]"]);
});

test("lockTextStream:多個監聽者各收一份;finalMessage 重複調用只跑一次、尾巴不重發", async () => {
  const src = source(["甲,乙"]);
  const s = lockTextStream(src, (x) => x);
  const a = collect(s), b = collect(s);
  await Promise.all([s.finalMessage(), s.finalMessage()]);
  assert.equal(a.join(""), "甲,乙");
  assert.deepEqual(b, a);
  assert.equal(src.runs, 1);
});

test("lockTextStream:上游錯誤與 abort 照傳;lock 為 null(en)原樣返回", async () => {
  const boom = new Error("boom");
  const src = source(["半"], boom);
  const s = lockTextStream(src, (x) => x);
  const errors = [];
  s.on("error", (e) => errors.push(e));
  await assert.rejects(s.finalMessage(), boom);
  assert.deepEqual(errors, [boom]);
  s.abort();
  assert.equal(src.aborted, 1);
  assert.equal(await scriptLocker("en"), null);
  assert.equal(lockTextStream(src, null), src);
});

test("lockDocumentTitle:切簡再切繁還原正本;轉頁後的新標題當新正本", () => {
  const zhs = (s) => s.replaceAll("盤", "盘"), id = (s) => s;
  const doc = { title: "命盤" };
  lockDocumentTitle(doc, zhs);
  assert.equal(doc.title, "命盘");
  lockDocumentTitle(doc, zhs);
  lockDocumentTitle(doc, id);
  assert.equal(doc.title, "命盤");
  doc.title = "合盤";
  lockDocumentTitle(doc, zhs);
  assert.equal(doc.title, "合盘");
});

test("lockDomScript:文字與 aria-label/title/alt 以原文為準,冪等可還原;其他屬性不動", () => {
  const nodes = [{ data: "命盤" }, { data: "plain" }];
  const el = (attrs) => ({ attrs, getAttribute: (a) => attrs[a] ?? null, setAttribute: (a, v) => (attrs[a] = v) });
  const child = el({ alt: "盤圖", href: "/盤" });
  const root = {
    ...el({ "aria-label": "盤" }),
    ownerDocument: { createTreeWalker: () => { let i = 0; return { nextNode: () => nodes[i++] ?? null }; } },
    querySelectorAll: () => [child],
  };
  const zhs = (s) => s.replaceAll("盤", "盘");
  lockDomScript(root, zhs);
  lockDomScript(root, zhs);
  assert.deepEqual(nodes.map((n) => n.data), ["命盘", "plain"]);
  assert.deepEqual([root.attrs["aria-label"], child.attrs.alt, child.attrs.href], ["盘", "盘圖", "/盤"]);
  lockDomScript(root, (s) => s);
  assert.deepEqual([nodes[0].data, root.attrs["aria-label"], child.attrs.alt], ["命盤", "盤", "盤圖"]);
});
