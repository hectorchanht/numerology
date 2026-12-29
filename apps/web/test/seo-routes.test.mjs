// 公開頁面 ↔ sitemap ↔ canonical ↔ robots ↔ manifest 是否一致。新增頁面忘記登記即紅。
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadFile, loadLib } from "./helpers/loadRoute.mjs";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(join(WEB, "public", f), "utf8");
const { SITE_BASE, SITE_ROUTES } = await loadLib("yijingSite");
const { ACADEMY_LESSONS } = await loadFile("app/yijing/academy/lessons.ts");
const listed = SITE_ROUTES.map((r) => r.path);
const pages = readdirSync(join(WEB, "app"), { recursive: true })
  .filter((f) => /(^|\/)page\.tsx$/.test(f) && !f.includes("["))
  .map((f) => ({ dir: dirname(`app/${f}`), path: `/${dirname(`app/${f}`).slice(4)}` }));
/** 個人本機頁,無公開內容可索引。 */
const PRIVATE = ["/yijing/history"];
/** 已知缺口,見下面 BUG 測試;修好即清空。 */
const KNOWN_MISSING = ["/daily", "/fengshui", "/hepan", "/name", "/qimen"];

test("sitemap:每條路由都有頁面,無重複", () => {
  assert.equal(new Set(listed).size, listed.length);
  const real = new Set([...pages.map((p) => p.path), ...ACADEMY_LESSONS.map((l) => `/yijing/academy/${l.id}`)]);
  assert.deepEqual(listed.filter((p) => !real.has(p)), [], "sitemap 指向不存在的頁");
});

test("sitemap:學院每一課都在內", () => {
  assert.deepEqual(ACADEMY_LESSONS.map((l) => `/yijing/academy/${l.id}`).filter((p) => !listed.includes(p)), []);
});

const missing = pages.map((p) => p.path).filter((p) => !listed.includes(p) && !PRIVATE.includes(p)).sort();
test("sitemap:沒有新增的漏登公開頁", () => {
  assert.deepEqual(missing.filter((p) => !KNOWN_MISSING.includes(p)), []);
});
test("BUG sitemap:所有公開頁都應在內", { todo: "SITE_ROUTES 漏了五個命理工具頁" }, () => {
  assert.deepEqual(missing, []);
});

test("sitemap.xml 輸出絕對 URL;robots 指向它並擋 /api/", async () => {
  const out = (await loadFile("app/sitemap.ts")).default();
  assert.deepEqual(out.map((e) => e.url), listed.map((p) => `${SITE_BASE}${p}`));
  const robots = read("robots.txt");
  assert.ok(robots.includes(`Sitemap: ${SITE_BASE}/sitemap.xml`) && /^Disallow: \/api\/$/m.test(robots));
});

test("每頁 canonical 指向自己,有標題與描述(自身或上層 layout)", async () => {
  for (const { dir, path } of pages) {
    const meta = {};
    for (let d = "app", rest = dir.split("/").slice(1); ; d = join(d, rest.shift())) {
      if (existsSync(join(WEB, d, "layout.tsx"))) Object.assign(meta, (await loadFile(join(d, "layout.tsx"))).metadata);
      if (!rest.length) break;
    }
    Object.assign(meta, (await loadFile(join(dir, "page.tsx"))).metadata);
    assert.equal(meta.alternates?.canonical, path, `${path} canonical`);
    assert.ok(meta.title && meta.description, `${path} 缺標題或描述`);
  }
  const lesson = await loadFile("app/yijing/academy/[lesson]/page.tsx");
  const seen = new Set();
  for (const { id } of ACADEMY_LESSONS) {
    const m = lesson.generateMetadata({ params: { lesson: id } });
    assert.equal(m.alternates.canonical, `/yijing/academy/${id}`);
    assert.ok(m.description && !seen.has(m.title), `${id} 標題重複或缺描述`);
    seen.add(m.title);
  }
});

test("manifest 與 metadata 引用的圖示檔都存在", async () => {
  const { metadata } = await loadFile("app/layout.tsx");
  const files = [...JSON.parse(read("manifest.webmanifest")).icons.map((i) => i.src), ...metadata.twitter.images, ...Object.values(metadata.icons), metadata.manifest, "/sw.js", "/dawn-analytics.js"];
  for (const f of files) assert.ok(existsSync(join(WEB, "public", f)), f);
});
