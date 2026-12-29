// 把 app/api/**/route.ts 連同它引用的 lib/*.ts 轉譯到 test-dist/route-harness/,讓純 Node 可直接調用 handler。
// - `@/lib/x` → 本地轉譯件;`@numerology/*` 走 workspace 真 dist(引擎、provider 都是真的)。
// - `@cloudflare/next-on-pages`(純 Node 無法 import)→ 樁:getRequestContext() 讀 setCf() 注入的 fake context。
// 只在測試使用;test-dist/ 已 gitignore。每個測試檔獨立目錄,避免並行互踩。
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(WEB, "test-dist", "route-harness", String(process.pid));
const STUB = join(OUT, "cf-stub.js");
const NAV_STUB = join(OUT, "nav-stub.js");
const emitted = new Set();

// iztro 的 kot()(譯名反查,線性掃全表的純函數)佔一次 prompt 組裝約 80% CPU。
// 測試裡按「語言 + 參數」記憶,結果不變,只省時間。
{
  const i18n = createRequire(import.meta.url)("iztro/lib/i18n");
  const real = i18n.kot;
  const memo = new Map();
  i18n.kot = (...args) => {
    const k = JSON.stringify([i18n.default.language, args]);
    if (!memo.has(k)) memo.set(k, real(...args));
    return memo.get(k);
  };
}

process.on("exit", () => rmSync(OUT, { recursive: true, force: true }));

function sourceOf(stem) {
  for (const ext of [".ts", ".tsx"]) if (existsSync(stem + ext)) return stem + ext;
  throw new Error(`找不到源文件: ${stem}`);
}

function emit(src) {
  const out = join(OUT, relative(WEB, src).replace(/\.tsx?$/, ".js"));
  if (emitted.has(src)) return out;
  emitted.add(src);
  const { outputText } = ts.transpileModule(readFileSync(src, "utf-8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
    fileName: src,
  });
  const js = outputText.replace(/(from\s*|import\s*\(?\s*)"([^"]+)"/g, (whole, head, spec) => {
    let target;
    if (spec === "@cloudflare/next-on-pages") target = STUB;
    else if (spec === "next/navigation") target = NAV_STUB;
    else if (spec === "next/link") return `${head}"next/link.js"`; // Next 14 無 exports map,純 Node ESM 要帶副檔名
    else if (spec.endsWith(".css")) return `${head}"data:text/javascript,"`;
    else if (spec.endsWith("?raw")) target = emitRaw(join(dirname(src), spec.slice(0, -4)));
    else if (spec.startsWith("@/")) target = emit(sourceOf(join(WEB, spec.slice(2))));
    else if (spec.startsWith(".")) target = emit(sourceOf(join(dirname(src), spec.replace(/\.js$/, ""))));
    else return whole;
    const rel = relative(dirname(out), target);
    return `${head}"${rel.startsWith(".") ? rel : `./${rel}`}"`;
  });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, js);
  return out;
}

/** `x.html?raw` → 導出字串的模組(同 next.config.mjs 的 asset/source)。 */
function emitRaw(src) {
  const out = join(OUT, `${relative(WEB, src)}.raw.js`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `export default ${JSON.stringify(readFileSync(src, "utf-8"))};\n`);
  return out;
}

/** 載入 apps/web 下任何 .ts / .tsx(頁面、組件)。next/navigation 的路徑與 query 讀 globalThis.__testNav。 */
export const loadFile = (file) => load(file);
/** 載入 app/api/<name>/route.ts,返回其 exports。 */
export const loadRoute = (name) => load(join("app/api", name, "route.ts"));
/** 載入 lib/<name>.ts(引用 Cloudflare binding 嘅 lib,test-dist 直接 import 會失敗)。 */
export const loadLib = (name) => load(join("lib", `${name}.ts`));

async function load(file) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    STUB,
    `export function getRequestContext() { const c = globalThis.__testCf; if (!c) throw new Error("no request context"); return c; }\n`,
  );
  writeFileSync(
    NAV_STUB,
    `const nav = () => globalThis.__testNav ?? {};
export const usePathname = () => nav().path ?? "/";
export const useSearchParams = () => new URLSearchParams(nav().query ?? "");
export const useRouter = () => ({ push() {}, replace() {}, back() {}, refresh() {}, prefetch() {} });
export const useParams = () => ({});
export const notFound = () => { throw new Error("NEXT_NOT_FOUND"); };
export const redirect = (to) => { throw new Error("NEXT_REDIRECT " + to); };
`,
  );
  return import(pathToFileURL(emit(join(WEB, file))).href);
}

export function memKv(seed = {}) {
  const m = new Map(Object.entries(seed));
  return {
    m,
    get: async (k) => m.get(k) ?? null,
    put: async (k, v) => void m.set(k, v),
    keys: (prefix) => [...m.keys()].filter((k) => k.startsWith(prefix)),
  };
}

/** fake Workers AI:流式回 SSE、非流式回 {response};記錄每次調用。reply 可為 Error。 */
export function fakeAi(reply, neurons = 5) {
  const calls = [];
  return {
    calls,
    async run(model, input) {
      calls.push({ model, input });
      const r = typeof reply === "function" ? reply(calls.length) : reply;
      if (r instanceof Error) throw r;
      if (!input.stream) return { response: r, usage: { neurons } };
      const enc = new TextEncoder();
      return new ReadableStream({
        start(c) {
          for (const ch of r.match(/[\s\S]{1,3}/g) ?? []) c.enqueue(enc.encode(`data: ${JSON.stringify({ response: ch })}\n\n`));
          c.enqueue(enc.encode(`data: ${JSON.stringify({ usage: { neurons } })}\n\ndata: [DONE]\n\n`));
          c.close();
        },
      });
    },
  };
}

/** 注入 fake Cloudflare context;返回 settle():等所有 waitUntil 後台寫入完成。 */
export function setCf({ ai, kv, env = {} } = {}) {
  const pending = [];
  globalThis.__testCf = {
    env: { AI: ai, AI_BUDGET_KV: kv, ...env },
    ctx: { waitUntil: (p) => void pending.push(p) },
  };
  return { settle: () => Promise.all(pending) };
}
export function clearCf() {
  globalThis.__testCf = undefined;
}

export const post = (body) =>
  new Request("http://test.local/api", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });

/**
 * 清掉會影響 provider 選擇的 env,預設 workers-ai(fake binding),並封住 global fetch。
 * 注意:OpenAI / Anthropic SDK 不經 global fetch,攔不住 —— BYOK 測試必須用 provider "custom"
 * + 本地 http server,切勿用 gemini / groq 等真 provider 走 POST 路由。
 */
export function isolate() {
  for (const k of Object.keys(process.env)) if (/^AI_|_API_KEY$|_BASE_URL$/.test(k)) delete process.env[k];
  process.env.AI_PROVIDER = "workers-ai";
  globalThis.fetch = async (url) => {
    throw new Error(`測試禁止外網請求: ${url}`);
  };
}
