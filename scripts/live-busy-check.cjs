#!/usr/bin/env node
// 慢按鈕(design lint T28)live 驗證:喺已部署站點撳 AI 解卦,AI request 喺 CDP Fetch 層截住
// HOLD_MS 再回 stub(唔耗 AI 額度),檢查等待期間按鈕 disabled + aria-busy + spinner + 全色 + 底部 bar,
// 之後回復。用法:node scripts/live-busy-check.cjs [base-url]
// 瀏覽器驅動:agent-board chrome.js(CHROME_JS 可覆寫路徑)。退出碼 0 = pass,1 = fail。
const path = require("path");
const os = require("os");
const Chrome = require(process.env.CHROME_JS || path.join(os.homedir(), "agent-board/chrome.js"));
const BASE = (process.argv[2] || "https://numerology-7v4.pages.dev").replace(/\/$/, "");
const HOLD_MS = 4000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const b = await Chrome.launch({ name: "live-busy-check", args: ["--window-size=1280,900"] });
  const send = (m, p = {}) => b.raw(m, p).then((x) => x.result || {});
  const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.value;
  let held = 0;
  try {
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Fetch.enable", { patterns: [{ urlPattern: "*interpret*", requestStage: "Request" }] });
    b.on("Fetch.requestPaused", async (p) => {
      held++;
      await sleep(HOLD_MS);
      await b.raw("Fetch.fulfillRequest", {
        requestId: p.requestId, responseCode: 200,
        responseHeaders: [{ name: "content-type", value: "text/plain; charset=utf-8" }],
        body: Buffer.from("stub").toString("base64"),
      });
    });
    await send("Page.navigate", { url: `${BASE}/yijing/meihua` });
    await sleep(5000);
    await ev(`[...document.querySelectorAll('button.btn')].find(x=>/起卦|cast/i.test(x.textContent))?.click()`);
    await sleep(1500);
    await ev(`document.querySelector('.yj-ai button.btn')?.click()`);
    await sleep(800);
    const st = `JSON.stringify((()=>{const b=document.querySelector('.yj-ai button.btn');if(!b)return {gone:true};const a=getComputedStyle(b,'::after');return {disabled:b.disabled,ariaBusy:b.getAttribute('aria-busy'),spinner:!!b.querySelector('.spinner'),opacity:getComputedStyle(b).opacity,bar:a.content!=='none'&&a.content!==''}})())`;
    const pending = JSON.parse(await ev(st));
    await sleep(HOLD_MS + 1000);
    const settled = JSON.parse(await ev(st));
    console.log("pending:", JSON.stringify(pending));
    console.log("settled:", JSON.stringify(settled), "held:", held);
    const ok = held === 1 && pending.disabled && pending.ariaBusy === "true" && pending.spinner && pending.opacity === "1" && pending.bar
      && !settled.disabled && !settled.spinner;
    console.log(ok ? "PASS" : "FAIL");
    process.exitCode = ok ? 0 : 1;
  } finally {
    await b.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
