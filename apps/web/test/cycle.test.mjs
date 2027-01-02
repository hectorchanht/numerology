import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildLifeTrend, themeOf, personalDaily,
  parseFourQuestion, fourQuestionHref,
  qimenActionCard, liuyaoActionCard, speechLang,
} from "../test-dist/cycle.js";
import { castChart } from "@numerology/engine";

test("themeOf:守/積累/推進門檻", () => {
  assert.equal(themeOf(0), "hold");
  assert.equal(themeOf(1.39), "hold");
  assert.equal(themeOf(1.4), "build");
  assert.equal(themeOf(2.4), "push");
});

test("buildLifeTrend:真命盤連續逐年、整數分、今年同轉折", () => {
  const chart = castChart({ year: 1990, month: 6, day: 15, hour: 10, minute: 30, gender: "男" });
  const tr = buildLifeTrend(chart.bazi.daYun, chart.bazi.tiaohou.useGods, 2026);
  assert.ok(tr.points.length >= 60, `points=${tr.points.length}`);
  for (let i = 1; i < tr.points.length; i++) {
    assert.equal(tr.points[i].year, tr.points[i - 1].year + 1, "逐年連續唔斷");
  }
  for (const p of tr.points) {
    assert.ok(Number.isInteger(p.score) && p.score >= 0 && p.score <= 4, `score=${p.score} 唔准假小數`);
    assert.equal(p.score, p.dayunSignal + p.yearSignal);
  }
  assert.equal(tr.now.point.year, 2026);
  assert.ok(tr.now.segment.startYear <= 2026 && tr.now.segment.endYear >= 2026);
  for (const y of tr.turningYears) {
    const seg = tr.segments.find((s) => s.startYear === y);
    const prev = tr.segments[tr.segments.indexOf(seg) - 1];
    assert.notEqual(seg.theme, prev.theme);
  }
  if (tr.nextTurn) assert.ok(tr.nextTurn.startYear > 2026);
});

test("buildLifeTrend:空大運唔爆", () => {
  const tr = buildLifeTrend([], ["丙"], 2026);
  assert.deepEqual(tr.points, []);
  assert.equal(tr.now, null);
  assert.equal(tr.nextTurn, null);
});

test("personalDaily:引動+無沖=push、沖日支=hold、合=steady起", () => {
  // 用神丙:丙午日透干 signal2;日支午,本命日支子 → 沖
  const clash = personalDaily({ dayGanZhi: "丙午", dayMaster: "甲", useGods: ["丙"], natalDayZhi: "子", natalYearZhi: "寅" });
  assert.equal(clash.signal, 2);
  assert.equal(clash.relation, "chongDay");
  assert.equal(clash.tone, "hold");
  const push = personalDaily({ dayGanZhi: "丙午", dayMaster: "甲", useGods: ["丙"], natalDayZhi: "未", natalYearZhi: "寅" });
  assert.equal(push.relation, "heDay"); // 午未合
  assert.equal(push.tone, "push");
  const none = personalDaily({ dayGanZhi: "庚申", dayMaster: "甲", useGods: ["丙"], natalDayZhi: "子", natalYearZhi: "寅" });
  assert.equal(none.signal, 0);
  assert.equal(none.tone, "hold");
  assert.equal(none.elementRelation, "controlsMe"); // 金剋木
});

test("四問:parse + href URL=state", () => {
  assert.equal(parseFourQuestion("trough"), "trough");
  assert.equal(parseFourQuestion("career"), "career");
  assert.equal(parseFourQuestion("nope"), null);
  assert.equal(parseFourQuestion(null), null);
  assert.equal(fourQuestionHref("move"), "/?q=move");
});

test("qimenActionCard:生門無空=act+方向、五不遇=wait", () => {
  const palaces = [
    { gong: 8, gongName: "艮", men: "生門", patterns: [], maXing: false, kongWang: false },
    { gong: 2, gongName: "坤", men: "死門", patterns: ["門迫"], maXing: false, kongWang: true },
    { gong: 5, gongName: "中", men: "", patterns: [], maXing: false, kongWang: false },
  ];
  const card = qimenActionCard(palaces, { wuBuYuShi: false, xunKong: "子丑" });
  assert.equal(card.timing, "act");
  assert.equal(card.direction, "northeast");
  assert.ok(card.avoid.includes("門迫"));
  assert.ok(card.avoid.some((a) => a.includes("子丑")));
  assert.equal(qimenActionCard(palaces, { wuBuYuShi: true, xunKong: "" }).timing, "wait");
});

test("liuyaoActionCard:世爻旬空=wait、有動爻=act、靜卦=probe", () => {
  const base = { shiYing: "世", moving: false, xunKong: false, yuePo: false, riPo: false };
  const other = { shiYing: "應", moving: false, xunKong: false, yuePo: false, riPo: false };
  assert.equal(liuyaoActionCard({ palace: "乾", kong: ["戌", "亥"], yaos: [{ ...base, xunKong: true }, other] }).timing, "wait");
  const act = liuyaoActionCard({ palace: "乾", kong: ["戌", "亥"], yaos: [base, { ...other, moving: true }] });
  assert.equal(act.timing, "act");
  assert.equal(act.direction, "northwest");
  assert.equal(liuyaoActionCard({ palace: "坎", kong: [], yaos: [base, other] }).timing, "probe");
});

test("speechLang:跟 locale", () => {
  assert.equal(speechLang("zht"), "zh-HK");
  assert.equal(speechLang("zhs"), "zh-CN");
  assert.equal(speechLang("en"), "en-US");
  assert.equal(speechLang("ja"), "ja-JP");
  assert.equal(speechLang("ko"), "ko-KR");
});
