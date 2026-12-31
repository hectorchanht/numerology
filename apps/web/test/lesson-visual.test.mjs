// 學院課文模板:圖先行、圖示配口訣、少字。逐課渲染真頁面驗收,另有必紅樣本證明檢查真係會紅。
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadFile } from "./helpers/loadRoute.mjs";
import { auditLessonHtml } from "./helpers/lessonAudit.mjs";
import { SECTION_LEAD_MAX, VISUAL_TEXT_MAX, splitLead, splitSentences } from "../test-dist/leadText.js";

const require = createRequire(import.meta.url);
const h = require("react").createElement;
const { renderToStaticMarkup } = require("react-dom/server");

const { ACADEMY_LESSONS: LESSONS } = await loadFile("app/yijing/academy/lessons.ts");
const { LESSON_VISUALS: VISUALS } = await loadFile("app/yijing/academy/visuals.ts");
const { default: Page } = await loadFile("app/yijing/academy/[lesson]/page.tsx");

const render = (id) => {
  globalThis.__testNav = { path: `/yijing/academy/${id}` };
  return renderToStaticMarkup(h(Page, { params: { lesson: id } }));
};
const audit = (html) => auditLessonHtml(html, { leadMax: SECTION_LEAD_MAX, visualMax: VISUAL_TEXT_MAX });
const rules = (html) => [...new Set(audit(html).map((f) => f.rule))];

const GOOD = render("hetu-luoshu");
const FIG = /<figure\b[\s\S]*?<\/figure>/.exec(GOOD)?.[0] ?? "";

test("樣本:合格課文零問題", () => assert.deepEqual(audit(GOOD), []));
test("樣本:圖放最後 → 紅", () => {
  assert.ok(FIG);
  assert.deepEqual(rules(GOOD.replace(FIG, "") + FIG), ["visual-not-first"]);
});
test("樣本:無圖 → 紅", () => assert.deepEqual(rules(GOOD.replace(FIG, "")), ["visual-missing"]));
test("樣本:圖示無口訣 → 紅", () => {
  const bad = GOOD.replace(/<span\b[^>]*data-memo[^>]*>[\s\S]*?<\/span>/, "");
  assert.notEqual(bad, GOOD);
  assert.deepEqual(rules(bad), ["memo-missing"]);
});
test("樣本:文字牆(不收「詳解」)→ 紅", () => {
  const bad = GOOD.replace(/<details\b[^>]*>|<\/details>/g, "");
  assert.notEqual(bad, GOOD);
  assert.deepEqual(rules(bad), ["text-wall"]);
});
test("樣本:詳解預設打開 → 紅", () => assert.deepEqual(rules(GOOD.replace(/<details\b/g, '<details open=""')), ["text-wall"]));

test("每一課的真頁面都合格", () => {
  assert.ok(LESSONS.length >= 78, `只有 ${LESSONS.length} 課`);
  const bad = LESSONS.flatMap((l) => audit(render(l.id)).map((f) => `${l.id}: ${f.rule} ${f.detail}`));
  assert.deepEqual(bad, []);
});

const POS = ["東南", "南", "西南", "東", "中", "西", "東北", "北", "西北"];
/** 段落有明言引自書中,口訣才可標 book。 */
const CREDIT = /書中|書裡|書裏|《天眼風水師》|原書|作者|歌訣|口訣/;

test("口訣:逐字出自本課課文,不得自創;標為書中者,該段須有出處", () => {
  assert.deepEqual(Object.keys(VISUALS).filter((id) => !LESSONS.some((l) => l.id === id)), [], "多餘圖解");
  for (const l of LESSONS) {
    const paras = l.sections.flatMap((s) => s.body);
    const items = VISUALS[l.id].items;
    assert.equal(new Set(items.map((i) => i.memo)).size, items.length, `${l.id} 口訣重複`);
    for (const it of items) {
      const where = `${l.id}「${it.label}」`;
      const from = paras.filter((p) => p.includes(it.memo));
      assert.ok(from.length, `${where} 口訣不在課文:${it.memo}`);
      if (it.book) assert.ok(from.some((p) => CREDIT.test(p)), `${where} 標為書中,但該段無出處`);
      assert.ok(Boolean(it.icon) !== Boolean(it.mark), `${where} 圖示與字符須二選一`);
      assert.equal(VISUALS[l.id].form === "grid9", POS.includes(it.pos), `${where} 方位`);
    }
  }
});

test("導語切法:一字不失,不超預算,不拆引文", () => {
  for (const l of LESSONS)
    for (const s of l.sections) {
      const { lead, rest } = splitLead(s.body);
      assert.equal(lead + rest.join(""), s.body.join(""), `${l.id} ${s.heading}`);
      assert.ok(lead.length > 0 && lead.length <= SECTION_LEAD_MAX, `${l.id} ${s.heading} ${lead.length}`);
    }
  assert.deepEqual(splitSentences("子曰：「學。習。」善。"), ["子曰：「學。習。」", "善。"]);
  assert.deepEqual(splitLead(["短。"]), { lead: "短。", rest: [] });
  // 單句超預算:退到分句
  const long = `${"甲".repeat(70)}，${"乙".repeat(70)}。`;
  assert.deepEqual(splitLead([long]), { lead: `${"甲".repeat(70)}，`, rest: [`${"乙".repeat(70)}。`] });
});

test("引文引號不重複(「「…」」)", () => {
  for (const l of LESSONS) assert.doesNotMatch(render(l.id).replace(/<[^>]*>/g, ""), /「「|」[。！？]?」/, l.id);
});
