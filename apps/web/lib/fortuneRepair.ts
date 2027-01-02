import type { FortuneAnalysis } from "@numerology/engine";
import type { Locale } from "./i18n.js";

/**
 * 前端確定性修復:服務端 makeFortuneLineFixer(packages/ai/src/prompts.ts)
 * 的客戶端鏡像,邏輯保持同步。
 * 用途:修復已緩存(KV/歷史記錄)的舊佔位文本,以及服務端未來新增的小標題形狀。
 * 渲染時應用,不改存檔原文。
 */

const GZ_RE = "[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]";
const PLACEHOLDER_RE = /[-–—]\s*[歲岁歳세]|[歲岁歳세][（(]\s*[-–—]\s*[)）]|[(（]\s*[-–—]\s*[)）]\s*[：:]|ages?\s*[-–—(\[]/i;

interface StepDecadal {
  ganzhi: string;
  palace: string;
}

function dayunHeadingLine(
  d: { ganZhi: string; startAge: number; endAge: number; startYear: number; endYear: number },
  locale: Locale,
): string {
  if (locale === "en")
    return `### ${d.ganZhi} Luck Period (ages ${d.startAge}–${d.endAge} / ${d.startYear}–${d.endYear})`;
  if (locale === "ja") return `### ${d.ganZhi}運（${d.startAge}–${d.endAge}歳／${d.startYear}–${d.endYear}年）`;
  if (locale === "ko") return `### ${d.ganZhi} 대운 (${d.startAge}–${d.endAge}세 / ${d.startYear}–${d.endYear}년)`;
  const yun = locale === "zhs" ? "运" : "運";
  const sui = locale === "zhs" ? "岁" : "歲";
  return `### ${d.ganZhi}${yun}（${d.startAge}–${d.endAge}${sui}／${d.startYear}–${d.endYear}年）`;
}

function liuNianHeadingLine(y: { year: number; ganZhi: string; age: number }, locale: Locale): string {
  if (locale === "en") return `### ${y.year} (${y.ganZhi}, age ${y.age})`;
  if (locale === "ja") return `### ${y.year}年（${y.ganZhi}、${y.age}歳）`;
  if (locale === "ko") return `### ${y.year}년 (${y.ganZhi}, ${y.age}세)`;
  const sui = locale === "zhs" ? "岁" : "歲";
  return `### ${y.year}年（${y.ganZhi}，${y.age}${sui}）`;
}

function dayunGanzhiInLine(line: string): string | null {
  const t = line.trim();
  let m = t.match(new RegExp(`^[\\s#>*\\-–—\\d.)\\]\\*]{0,12}(${GZ_RE})(?:[運运]|\\s*대운|\\s+Luck Period)`));
  if (m) return m[1]!;
  if (t.length <= 36) {
    m = t.match(new RegExp(`(${GZ_RE})(?:[運运]|\\s*대운|\\s+Luck Period)\\s*$`));
    if (m) return m[1]!;
  }
  if (PLACEHOLDER_RE.test(t) && t.length <= 64) {
    m = t.match(new RegExp(`(${GZ_RE})(?:[運运]|\\s*대운|\\s+Luck Period)`));
    if (m) return m[1]!;
  }
  return null;
}

/** 對單份報告 markdown 做確定性修復(小標題數字 + 紫微大限:無/錯配 + 去重連續小標題)。 */
export function repairFortuneMarkdown(
  markdown: string,
  fortune: FortuneAnalysis,
  locale: Locale,
): string {
  const dayun = new Map<string, { heading: string; startYear: number; decadal: StepDecadal | null }>();
  for (const d of fortune.bazi.daYun) {
    const dec = (d as { ziweiDecadal?: { heavenlyStem?: string; earthlyBranch?: string; palaceName?: string } }).ziweiDecadal;
    dayun.set(d.ganZhi, {
      heading: dayunHeadingLine(d, locale),
      startYear: d.startYear,
      decadal:
        dec && dec.heavenlyStem && dec.earthlyBranch
          ? { ganzhi: dec.heavenlyStem + dec.earthlyBranch, palace: dec.palaceName ?? "" }
          : null,
    });
  }
  const yearByYear = new Map<string, string>();
  const liuNianByYear = new Map<string, { ganZhi: string; age: number }>();
  for (const y of fortune.bazi.liuNian) {
    yearByYear.set(String(y.year), liuNianHeadingLine(y, locale));
    liuNianByYear.set(String(y.year), { ganZhi: y.ganZhi, age: y.age });
  }
  const yearByGanzhi = new Map<string, string>();
  for (const y of fortune.bazi.liuNian) {
    if (!yearByGanzhi.has(y.ganZhi)) yearByGanzhi.set(y.ganZhi, liuNianHeadingLine(y, locale));
  }
  const decadalByYear = new Map<number, StepDecadal>();
  for (const y of fortune.bazi.liuNian) {
    const d = fortune.bazi.daYun.find((s) => s.startYear <= y.year && y.year <= s.endYear);
    const dec = (d as { ziweiDecadal?: { heavenlyStem?: string; earthlyBranch?: string; palaceName?: string } } | undefined)?.ziweiDecadal;
    if (dec && dec.heavenlyStem && dec.earthlyBranch) {
      decadalByYear.set(y.year, { ganzhi: dec.heavenlyStem + dec.earthlyBranch, palace: dec.palaceName ?? "" });
    }
  }
  const cur = (fortune as { ziwei?: { decadal?: { heavenlyStem?: string; earthlyBranch?: string; palaceName?: string } } }).ziwei?.decadal;
  let current: StepDecadal | null =
    cur && cur.heavenlyStem && cur.earthlyBranch
      ? { ganzhi: cur.heavenlyStem + cur.earthlyBranch, palace: cur.palaceName ?? "" }
      : null;
  let seenStep = false;

  const decadalNoneRe = /紫微大限\s*[：:]\s*(?:無|无|没有|未提供|暂无|[—–\-])\s*(?=$|[。，,；;、\s])/;
  const decadalMismatchRe = new RegExp(`紫微大限\\s*[：:]\\s*(${GZ_RE})(?![運运])`);
  const gzRe = new RegExp(`(${GZ_RE})`);

  const fixLine = (line: string): string => {
    const gz = dayunGanzhiInLine(line);
    if (gz) {
      const step = dayun.get(gz);
      if (step) {
        if (step.decadal) current = step.decadal;
        seenStep = true;
        if (!line.includes(String(step.startYear))) return step.heading;
        return line;
      }
    }
    const t = line.trim();
    if (!/[運运]|대운/.test(t)) {
      const yrm = t.match(/(\d{4})/);
      const gm = t.match(gzRe);
      if (yrm) {
        const fixed = yearByYear.get(yrm[1]!);
        const entry = liuNianByYear.get(yrm[1]!);
        const alreadyRight =
          !!entry &&
          t.includes(yrm[1]!) &&
          (!gm || t.includes(gm[1]!)) &&
          t.includes(String(entry.age)) &&
          (!gm || gm[1] === entry.ganZhi);
        if (fixed && !alreadyRight && (PLACEHOLDER_RE.test(t) || /^#{1,4}\s/.test(t))) {
          current = decadalByYear.get(Number(yrm[1]!)) ?? null;
          seenStep = true;
          return fixed;
        }
        if (fixed && alreadyRight) {
          current = decadalByYear.get(Number(yrm[1]!)) ?? current;
          seenStep = true;
        }
      } else if (gm && (/[年년]/.test(t) || /age/i.test(t))) {
        const fixed = yearByGanzhi.get(gm[1]!);
        if (fixed && (t.length <= 28 || /^#{1,4}\s/.test(t))) {
          const yr = [...liuNianByYear.entries()].find(([, e]) => e.ganZhi === gm[1]!)?.[0];
          current = (yr !== undefined ? decadalByYear.get(Number(yr)) : undefined) ?? null;
          seenStep = true;
          return fixed;
        }
      }
    }
    if (/^##(?!#)/.test(t)) {
      if (seenStep) current = null;
    }
    if (current) {
      if (decadalNoneRe.test(line)) {
        return line.replace(decadalNoneRe, `紫微大限：${current.ganzhi}（行${current.palace}）`);
      }
      const mm = line.match(decadalMismatchRe);
      if (mm && mm[1] !== current.ganzhi && t.length <= 64) {
        return line.replace(mm[0], `紫微大限：${current.ganzhi}（行${current.palace}）`);
      }
    }
    return line;
  };

  return dedupeHeadings(markdown.split("\n").map(fixLine)).join("\n");
}

/* ── 去重連續小標題 ─────────────────────────────────────────────
 * 模型常把同一小標題寫兩次:一次 markdown 標題,一次加粗 lead-in
 * (或修復把佔位行提為規範標題,旁邊已有一個規範標題)。
 * 只處理「相鄰(僅隔空行)」且 identity 相同的標題行:
 *  - 純標題行(第二個) → 整行丟棄;
 *  - 加粗 lead-in 帶正文 → 去標題留正文。
 * 正文中的同年提及(非標題樣式、或後面還有實質文字)永不動;
 * 不同年份/干支永不動。
 */

/** 規範小標題 identity(標題樣式行才有):大運→D:干支:起始年;流年→Y:年份:干支。 */
function headingIdentity(line: string): string | null {
  const t = line.trim();
  const styled = /^#{1,4}\s/.test(t) || /^\*\*/.test(t);
  const s = t
    .replace(/^[#>*\-–—\s　]+/, "")
    .replace(/\(/g, "（")
    .replace(/\)/g, "）")
    .replace(/[*_~\s　]+/g, "");
  // 大運:干支運（…YYYY…）/ en "GZ Luck Period (…YYYY…)"
  let m = s.match(new RegExp(`^(${GZ_RE})(?:[運运]|대운|LuckPeriod)（([^）]*)）`));
  if (m) {
    const ym = m[2]!.match(/(\d{4})/);
    if (!ym) return null;
    if (!styled && s.slice(m[0].length).replace(/^[：:]+$/, "") !== "") return null;
    return `D:${m[1]}:${ym[1]}`;
  }
  // 流年:YYYY年（干支…）/ en "YYYY (GZ, …)"
  m = s.match(/^(\d{4})[年년]?（([^）]*)）/);
  if (m) {
    const gm = m[2]!.match(new RegExp(`^${GZ_RE}`));
    if (!gm) return null;
    if (!styled && s.slice(m[0].length).replace(/^[：:]+$/, "") !== "") return null;
    return `Y:${m[1]}:${gm[0]}`;
  }
  return null;
}

/** 去掉行首的標題前綴(## / **加粗** / 規範標題至第一個）),保留後面正文。 */
function stripHeadingPrefix(line: string): string {
  const t = line.trim().replace(/^#{1,4}\s*/, "");
  let m = t.match(/^\*\*(.+?)\*\*\s*[：:]?\s*/);
  if (m) return t.slice(m[0].length);
  m = t.match(/^.+?[）)]\s*[：:]?\s*/);
  if (m) return t.slice(m[0].length);
  return "";
}

function dedupeHeadings(lines: string[]): string[] {
  const out: string[] = [];
  let lastId: string | null = null;
  let clean = true; // 自上個標題以來只見過空行
  for (const line of lines) {
    const id = headingIdentity(line);
    if (id !== null) {
      if (id === lastId && clean) {
        const rest = stripHeadingPrefix(line);
        if (rest.trim() !== "") {
          out.push(rest); // lead-in 帶正文:去標題留正文
          lastId = null;
          clean = false;
        }
        // 純標題行:整行丟棄,保留 lastId/clean(連三個同標題亦丟)
        continue;
      }
      lastId = id;
      clean = true;
      out.push(line);
      continue;
    }
    out.push(line);
    if (line.trim() !== "") {
      lastId = null;
      clean = false;
    }
  }
  return out;
}
