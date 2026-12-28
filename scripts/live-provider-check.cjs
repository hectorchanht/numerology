#!/usr/bin/env node
// 已部署站點上驗證 AI provider:錯誤原因、選單、Mac 推理模型。說明見 docs/live-provider-check.md。
// 用法:node scripts/live-provider-check.cjs <badkey|picker|mac|models|modeladd|modelerr> [base-url] [screenshot.png]
// 瀏覽器驅動:agent-board chrome.js(CHROME_JS 可覆寫路徑)。退出碼 0 = pass,1 = fail。
const path = require("path");
const os = require("os");
const fs = require("fs");
const Chrome = require(process.env.CHROME_JS || path.join(os.homedir(), "agent-board/chrome.js"));
const MODES = {
  // 錯 key:卡內要直接見到上游真實原因
  badkey: { ai: { provider: "openrouter", keys: { openrouter: "sk-or-invalid" }, model: "" }, waitS: 20,
    ok: (t) => t.startsWith("ERROR") && /401/.test(t) && !/error code: 50\d/.test(t) },
  // 舊設定揀咗 Pollinations:返去預設,選單亦冇呢個選項
  picker: { ai: { provider: "pollinations", keys: {}, model: "openai" }, waitS: 0,
    ok: (t) => /Workers AI \| ✓/.test(t) && /Mac LLM/.test(t) && !/Pollinations/.test(t) },
  // Mac 推理模型:要有答案,唔可以係規劃獨白
  mac: { ai: { provider: "mac-llm", keys: {}, model: "qwen3:30b" }, waitS: 240,
    ok: (t) => t.startsWith("ANSWER") && !/<think>|用戶要求|使用者要求|首先[,，]/.test(t) },
};
// 開模型 pill:provider 即時列表 / 加減模型即反映(假 /api/models 回應)/ 錯 key 見到 provider 原話
const pill = ".ai-pills .pill.model";
MODES.models = { ai: { provider: "workers-ai", keys: {}, model: "" }, waitS: 0, pill,
  ok: (t) => /即時列表/.test(t) && t.split(" | ").length > 10 };
MODES.modeladd = { ai: { provider: "workers-ai", keys: {}, model: "" }, waitS: 0, pill,
  answer: { provider: "workers-ai", models: [{ id: "@cf/v/just-added" }] },
  ok: (t) => /即時列表/.test(t) && /just-added/.test(t) && !/llama|gpt-oss/.test(t) };
MODES.modelerr = { ai: { provider: "groq", keys: { groq: "gsk-invalid-key" }, model: "" }, waitS: 0, pill,
  ok: (t) => /讀取模型清單失敗: Invalid API Key \(HTTP 401\)/.test(t) && !/gsk-invalid/.test(t) };
const mode = MODES[process.argv[2]];
if (!mode) { console.error("usage: live-provider-check.cjs <badkey|picker|mac|models|modeladd|modelerr> [base-url] [screenshot.png]"); process.exit(2); }
const BASE = (process.argv[3] || "https://numerology.dawnstudio.app").replace(/\/$/, "");
const SHOT = process.argv[4];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const b = await Chrome.launch({ name: "live-provider-check", args: ["--window-size=390,900"] });
  const send = (m, p = {}) => b.raw(m, p).then((x) => x.result || {});
  const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.value;
  try {
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    b.on("Runtime.exceptionThrown", (p) => console.log("PAGE EXCEPTION", (p.exceptionDetails.exception?.description || p.exceptionDetails.text || "").slice(0, 400)));
    b.on("Network.responseReceived", (p) => { if (p.response.status >= 400) console.log("HTTP", p.response.status, p.response.url); });
    const saved = JSON.stringify({ baseURL: "", systemPrompt: "", ...mode.ai });
    await send("Page.addScriptToEvaluateOnNewDocument", {
      source: `if(!localStorage.getItem("mingli.ai.v1"))localStorage.setItem("mingli.ai.v1",${JSON.stringify(saved)})`,
    });
    if (mode.answer) await send("Page.addScriptToEvaluateOnNewDocument", {
      source: `{ const real = window.fetch; window.fetch = (u, i) => String(u).includes("/api/models?") ? Promise.resolve(new Response(${JSON.stringify(JSON.stringify(mode.answer))})) : real(u, i); }`,
    });
    await send("Page.navigate", { url: `${BASE}/yijing/meihua` });
    await sleep(5000);
    await ev(`[...document.querySelectorAll("button.btn")].find((x) => /起卦/.test(x.textContent))?.click()`);
    await sleep(1800);
    let text = "";
    if (mode.waitS === 0) {
      await ev(`document.querySelector(${JSON.stringify(mode.pill || ".ai-pills .pill")})?.scrollIntoView({ block: "center" })`);
      await sleep(300);
      await ev(`document.querySelector(${JSON.stringify(mode.pill || ".ai-pills .pill")})?.click()`);
      await sleep(700);
      for (let i = 0; i < 24 && await ev(`!!document.querySelector(".ai-picker-spinner")`); i++) await sleep(500);
      text = (await ev(`document.querySelector(".ai-picker")?.innerText.replace(/\\n/g, " | ")`)) || "";
    } else {
      await ev(`document.querySelector(".yj-ai button.btn")?.click()`);
      for (let i = 0; i < mode.waitS * 2 && !text; i++) {
        await sleep(500);
        text = await ev(`(() => { const e = document.querySelector(".yj-ai [role=alert]"); if (e) return "ERROR " + e.innerText;
          const a = document.querySelector(".yj-ai [aria-busy=false] .yj-ai-text"); return a ? "ANSWER " + a.innerText : ""; })()`) || "";
      }
    }
    if (SHOT) fs.writeFileSync(SHOT, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
    // 開住的卡片要完整留在畫面內(長清單在卡內 scroll)
    const inView = !mode.pill || await ev(`(() => { const r = document.querySelector(".ai-picker")?.closest('[role="dialog"]')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight; })()`);
    if (!inView) console.log("card outside the viewport");
    const ok = mode.ok(text) && inView;
    console.log(text || "(nothing rendered)");
    console.log(ok ? "PASS" : "FAIL");
    process.exitCode = ok ? 0 : 1;
  } finally {
    await b.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
