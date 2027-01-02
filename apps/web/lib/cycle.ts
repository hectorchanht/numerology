import { luckSteps, stepYears, useGodSignal, yearGanZhi, ganWuXing, type UseGodSignal } from "./ganzhi.js";

/**
 * 週期復盤純函數(2026-12-16 玉虚宫學習 P0):人生走勢線、個人化今日、
 * 四問入口、決策占行動卡。全部確定性排盤訊號,零 AI、零假精確分數——
 * 走勢分只係「大運引動度(0–2) + 流年引動度(0–2)」嘅整數和(0–4),
 * 算法喺 UI 公開標註,唔扮預測準確率。
 */

/* ── 1. 人生走勢線 ─────────────────────────────────────────────── */

export type TrendTheme = "hold" | "build" | "push";

export interface TrendPoint {
  year: number;
  ganZhi: string;
  dayunGanZhi: string;
  /** 整數 0–4 = 大運引動度 + 流年引動度 */
  score: number;
  dayunSignal: UseGodSignal;
  yearSignal: UseGodSignal;
}

export interface TrendSegment {
  ganZhi: string;
  startYear: number;
  endYear: number;
  startAge: number;
  endAge: number;
  theme: TrendTheme;
  /** 段內逐年 score 平均(只供分主題,UI 唔顯示小數) */
  avgScore: number;
  /** 低谷段:主題為守且平均引動偏低 */
  trough: boolean;
}

export interface LifeTrend {
  points: TrendPoint[];
  segments: TrendSegment[];
  now: { point: TrendPoint; segment: TrendSegment } | null;
  /** 下一個主題轉換嘅大運起點(冇就 null) */
  nextTurn: TrendSegment | null;
  /** 主題轉換年份(轉折年) */
  turningYears: number[];
}

interface DaYunLike { ganZhi: string; startAge: number; endAge: number; startYear: number }

export function themeOf(avgScore: number): TrendTheme {
  if (avgScore >= 2.4) return "push";
  if (avgScore >= 1.4) return "build";
  return "hold";
}

export function buildLifeTrend(
  daYun: readonly DaYunLike[],
  useGods: readonly string[],
  thisYear: number,
): LifeTrend {
  const steps = luckSteps({ daYun: daYun as never });
  const points: TrendPoint[] = [];
  const segments: TrendSegment[] = [];
  for (const step of steps) {
    const years = stepYears(step as never);
    const dayunSignal = useGodSignal(step.ganZhi, useGods);
    let sum = 0;
    for (const year of years) {
      const gz = yearGanZhi(year);
      const yearSignal = useGodSignal(gz, useGods);
      const score = dayunSignal + yearSignal;
      sum += score;
      points.push({ year, ganZhi: gz, dayunGanZhi: step.ganZhi, score, dayunSignal, yearSignal });
    }
    const avgScore = years.length ? sum / years.length : 0;
    const theme = themeOf(avgScore);
    segments.push({
      ganZhi: step.ganZhi,
      startYear: step.startYear,
      endYear: years[years.length - 1] ?? step.startYear,
      startAge: step.startAge,
      endAge: step.endAge,
      theme,
      avgScore,
      trough: theme === "hold" && avgScore <= 1,
    });
  }
  const nowPoint = points.find((p) => p.year === thisYear) ?? null;
  const nowSegment = nowPoint
    ? segments.find((s) => thisYear >= s.startYear && thisYear <= s.endYear) ?? null
    : null;
  const turningYears = segments
    .filter((s, i) => i > 0 && s.theme !== segments[i - 1]!.theme)
    .map((s) => s.startYear);
  const nextTurn = nowSegment
    ? segments.find((s) => s.startYear > thisYear && s.theme !== nowSegment.theme) ?? null
    : null;
  return {
    points,
    segments,
    now: nowPoint && nowSegment ? { point: nowPoint, segment: nowSegment } : null,
    nextTurn,
    turningYears,
  };
}

/* ── 2. 個人化今日 ─────────────────────────────────────────────── */

const ZHI_ORDER = "子丑寅卯辰巳午未申酉戌亥";
const LIUHE: Record<string, string> = {
  子: "丑", 丑: "子", 寅: "亥", 亥: "寅", 卯: "戌", 戌: "卯",
  辰: "酉", 酉: "辰", 巳: "申", 申: "巳", 午: "未", 未: "午",
};
const SHENG: Record<string, string> = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
const KE: Record<string, string> = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };

export type DailyTone = "push" | "steady" | "hold";
export type DailyRelation = "chongDay" | "chongYear" | "heDay" | "heYear" | "sameDay" | "none";
export type ElementRelation = "same" | "feedsMe" | "iFeed" | "controlsMe" | "iControl" | "none";

export interface PersonalDaily {
  signal: UseGodSignal;
  relation: DailyRelation;
  elementRelation: ElementRelation;
  tone: DailyTone;
}

export function personalDaily(input: {
  dayGanZhi: string;
  dayMaster: string;
  useGods: readonly string[];
  natalDayZhi: string;
  natalYearZhi: string;
}): PersonalDaily {
  const dayZhi = input.dayGanZhi[1] ?? "";
  const signal = useGodSignal(input.dayGanZhi, input.useGods);
  const isChong = (a: string, b: string) =>
    a.length === 1 && b.length === 1 &&
    Math.abs(ZHI_ORDER.indexOf(a) - ZHI_ORDER.indexOf(b)) === 6;
  let relation: DailyRelation = "none";
  if (isChong(dayZhi, input.natalDayZhi)) relation = "chongDay";
  else if (isChong(dayZhi, input.natalYearZhi)) relation = "chongYear";
  else if (LIUHE[dayZhi] === input.natalDayZhi) relation = "heDay";
  else if (LIUHE[dayZhi] === input.natalYearZhi) relation = "heYear";
  else if (dayZhi && dayZhi === input.natalDayZhi) relation = "sameDay";

  const dmEl = ganWuXing(input.dayMaster);
  const dayEl = ganWuXing(input.dayGanZhi[0] ?? "");
  let elementRelation: ElementRelation = "none";
  if (dmEl && dayEl) {
    if (dmEl === dayEl) elementRelation = "same";
    else if (SHENG[dayEl] === dmEl) elementRelation = "feedsMe";
    else if (SHENG[dmEl] === dayEl) elementRelation = "iFeed";
    else if (KE[dayEl] === dmEl) elementRelation = "controlsMe";
    else if (KE[dmEl] === dayEl) elementRelation = "iControl";
  }

  const clash = relation === "chongDay" || relation === "chongYear";
  const tone: DailyTone =
    signal === 2 && !clash ? "push" : signal === 0 || clash ? "hold" : "steady";
  return { signal, relation, elementRelation, tone };
}

/* ── 3. 四問入口 ───────────────────────────────────────────────── */

export const FOUR_QUESTION_IDS = ["trough", "career", "move", "turn"] as const;
export type FourQuestionId = (typeof FOUR_QUESTION_IDS)[number];

export function parseFourQuestion(raw: string | null | undefined): FourQuestionId | null {
  return (FOUR_QUESTION_IDS as readonly string[]).includes(raw ?? "")
    ? (raw as FourQuestionId)
    : null;
}

/** URL = state:四問深連結,refresh / 分享可重現落點。 */
export function fourQuestionHref(id: FourQuestionId): string {
  return `/?q=${id}`;
}

/* ── 4. 決策占行動卡 ───────────────────────────────────────────── */

export type ActionTiming = "act" | "probe" | "wait";

export interface ActionCard {
  timing: ActionTiming;
  /** 方位 key(見 i18n act.dir.*)或奇門宮名 */
  direction: string;
  /** 避忌標籤(格局 / 空亡地支等原文,UI 以 z() 轉字形) */
  avoid: string[];
  /** 結論 key 後綴:act / probe / wait */
  conclusion: ActionTiming;
}

interface QimenPalaceLike {
  gong: number; gongName: string; men: string;
  patterns: string[]; maXing: boolean; kongWang: boolean;
}

const MEN_SCORE: Record<string, number> = {
  生門: 3, 開門: 3, 休門: 2, 景門: 1, 杜門: 1, 傷門: -2, 驚門: -2, 死門: -2,
};
const GONG_DIR: Record<number, string> = {
  1: "north", 2: "southwest", 3: "east", 4: "southeast",
  6: "northwest", 7: "west", 8: "northeast", 9: "south",
};

export function qimenActionCard(
  palaces: readonly QimenPalaceLike[],
  opts: { wuBuYuShi: boolean; xunKong: string },
): ActionCard {
  const scored = palaces
    .filter((p) => p.gong !== 5 && p.men)
    .map((p) => ({
      p,
      score:
        (MEN_SCORE[p.men] ?? 0) +
        (p.maXing ? 1 : 0) -
        (p.kongWang ? 2 : 0) -
        p.patterns.length,
    }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  const avoid = [...new Set(palaces.flatMap((p) => p.patterns))].slice(0, 4);
  if (opts.xunKong) avoid.push(`空亡${opts.xunKong}`);
  const timing: ActionTiming =
    opts.wuBuYuShi || !best || best.p.kongWang
      ? "wait"
      : best.score >= 2
        ? "act"
        : "probe";
  return {
    timing,
    direction: best ? (GONG_DIR[best.p.gong] ?? "none") : "none",
    avoid,
    conclusion: timing,
  };
}

interface LiuyaoYaoLike {
  shiYing: string; moving: boolean;
  xunKong: boolean; yuePo: boolean; riPo: boolean;
}

const PALACE_DIR: Record<string, string> = {
  乾: "northwest", 兌: "west", 離: "south", 震: "east",
  巽: "southeast", 坎: "north", 艮: "northeast", 坤: "southwest",
};

export function liuyaoActionCard(input: {
  palace: string;
  kong: readonly string[];
  yaos: readonly LiuyaoYaoLike[];
}): ActionCard {
  const shi = input.yaos.find((y) => y.shiYing === "世");
  const moving = input.yaos.filter((y) => y.moving).length;
  const avoid: string[] = [];
  if (input.kong.length) avoid.push(`旬空${input.kong.join("")}`);
  if (shi?.yuePo) avoid.push("世爻月破");
  if (shi?.riPo) avoid.push("世爻日破");
  if (shi?.xunKong) avoid.push("世爻旬空");
  const timing: ActionTiming =
    shi && (shi.xunKong || shi.yuePo || shi.riPo)
      ? "wait"
      : moving >= 1
        ? "act"
        : "probe";
  return {
    timing,
    direction: PALACE_DIR[input.palace] ?? "none",
    avoid,
    conclusion: timing,
  };
}

/* ── 5. 語音輸入 ───────────────────────────────────────────────── */

/** locale → Web Speech 語言;唔支援嘅瀏覽器 UI 直接隱藏 mic。 */
export function speechLang(locale: string): string {
  if (locale === "zhs") return "zh-CN";
  if (locale === "en") return "en-US";
  if (locale === "ja") return "ja-JP";
  if (locale === "ko") return "ko-KR";
  return "zh-HK";
}
