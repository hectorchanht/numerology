// 課文頁驗收(Hector 2026-10-31):第一節之前先見圖;每個圖示配自己嗰句口訣;畫面字數有上限。
// 只看渲染出來的 HTML,不看資料檔:模板或資料任何一邊壞,都會喺度紅。
const text = (html) => html.replace(/<[^>]*>/g, "").replace(/&[a-z]+;|&#\w+;/g, "x").replace(/\s+/g, "");
const all = (html, re) => [...html.matchAll(re)];

/** @returns {{rule: string, detail: string}[]} 空陣列 = 合格 */
export function auditLessonHtml(html, { leadMax, visualMax }) {
  const out = [];
  const add = (rule, detail) => out.push({ rule, detail });

  const fig = /<figure\b[^>]*\bdata-lesson-visual=[^>]*>([\s\S]*?)<\/figure>/.exec(html);
  const sections = all(html, /<section\b[^>]*>([\s\S]*?)<\/section>/g);
  if (!sections.length) add("no-sections", "頁面沒有任何課文節,無從驗收");

  if (!fig) add("visual-missing", "無開場圖解");
  else {
    if (sections.length && fig.index > sections[0].index) add("visual-not-first", "圖解在第一節課文之後");
    const items = all(fig[1], /<li\b[^>]*\bdata-visual-item\b[^>]*>([\s\S]*?)<\/li>/g);
    if (items.length < 2) add("visual-empty", `圖解只有 ${items.length} 個圖示`);
    items.forEach(([, item], i) => {
      const mark = /<span class="lv-mark"[^>]*>([\s\S]*?)<\/span>/.exec(item)?.[1] ?? "";
      if (!/<svg\b/.test(mark) && !text(mark)) add("mark-missing", `第 ${i + 1} 項無圖示`);
      const memo = text(/<span\b[^>]*\bdata-memo\b[^>]*>([\s\S]*?)<\/span>/.exec(item)?.[1] ?? "");
      if (!memo) add("memo-missing", `第 ${i + 1} 個圖示無口訣`);
    });
    const n = text(fig[1].replace(/<figcaption[\s\S]*?<\/figcaption>/, "")).length;
    if (n > visualMax) add("visual-wordy", `圖解 ${n} 字,上限 ${visualMax}`);
  }

  sections.forEach(([, s], i) => {
    const shown = text(s.replace(/<h2\b[\s\S]*?<\/h2>/, "").replace(/<details\b(?![^>]*\bopen\b)[\s\S]*?<\/details>/g, "")).length;
    if (shown > leadMax) add("text-wall", `第 ${i + 1} 節露出 ${shown} 字,上限 ${leadMax}`);
    if (!shown) add("text-empty", `第 ${i + 1} 節無導語`);
  });
  return out;
}
