"use client";

import type { ChartResult } from "@numerology/engine";
import { useLocale, useScript, type TKey } from "@/lib/i18n";
import { buildLifeTrend, type ActionCard as ActionCardData, type TrendTheme } from "@/lib/cycle";

const THEME_KEY: Record<TrendTheme, TKey> = {
  hold: "trend.themeHold", build: "trend.themeBuild", push: "trend.themePush",
};
const NOW_KEY: Record<TrendTheme, TKey> = {
  hold: "trend.nowHold", build: "trend.nowBuild", push: "trend.nowPush",
};
const DIR_KEY: Record<string, TKey> = {
  north: "act.dirNorth", south: "act.dirSouth", east: "act.dirEast", west: "act.dirWest",
  northeast: "act.dirNortheast", northwest: "act.dirNorthwest",
  southeast: "act.dirSoutheast", southwest: "act.dirSouthwest", none: "act.dirNone",
};

/**
 * 人生走勢線:大運段 + 逐年流年合成一條連續線(確定性,零 AI)。
 * 分數 = 大運引動度 + 流年引動度(整數 0–4),算法摺喺 details 公開。
 */
export function LifeTrend({ chart, onAsk }: { chart: ChartResult; onAsk?: () => void }) {
  const { t } = useLocale();
  const { z } = useScript();
  const thisYear = new Date().getFullYear();
  const trend = buildLifeTrend(chart.bazi.daYun, chart.bazi.tiaohou.useGods, thisYear);
  if (!trend.points.length) return null;
  const first = trend.points[0]!;
  const last = trend.points[trend.points.length - 1]!;
  const span = Math.max(1, last.year - first.year);
  const x = (year: number) => ((year - first.year) / span) * 100;
  const y = (score: number) => 30 - score * 6.5;
  const line = trend.points.map((p) => `${x(p.year).toFixed(2)},${y(p.score).toFixed(2)}`).join(" ");
  const now = trend.now;

  return (
    <div className="card trend-card">
      <div className="trend-head">
        <span className="trend-title">{t("trend.title")}</span>
        {now ? (
          <span className="tag trend-now-tag">
            {t("trend.thisYear", { year: thisYear, gz: z(now.point.ganZhi) })} · {t(THEME_KEY[now.segment.theme])}
          </span>
        ) : null}
      </div>
      {now ? <p className="trend-now">{t(NOW_KEY[now.segment.theme])}</p> : null}
      <svg
        className="trend-svg"
        viewBox="0 0 100 34"
        preserveAspectRatio="none"
        role="img"
        aria-label={now ? t(NOW_KEY[now.segment.theme]) : t("trend.title")}
      >
        {trend.segments.map((s, i) => (
          <rect
            key={s.startYear}
            className={s.trough ? "trend-band trough" : i % 2 ? "trend-band alt" : "trend-band"}
            x={x(s.startYear)}
            y={0}
            width={Math.max(0.6, x(s.endYear) - x(s.startYear))}
            height={34}
          />
        ))}
        <polyline className="trend-line" points={line} fill="none" vectorEffect="non-scaling-stroke" />
        {trend.turningYears.map((yr) => (
          <line key={yr} className="trend-turn" x1={x(yr)} x2={x(yr)} y1={2} y2={32} vectorEffect="non-scaling-stroke" />
        ))}
        {now ? (
          <>
            <line className="trend-now-line" x1={x(thisYear)} x2={x(thisYear)} y1={0} y2={34} vectorEffect="non-scaling-stroke" />
            <circle className="trend-now-dot" cx={x(thisYear)} cy={y(now.point.score)} r={1.6} />
          </>
        ) : null}
      </svg>
      <div className="trend-years" aria-hidden="true">
        <span>{first.year}</span>
        <span>{thisYear}</span>
        <span>{last.year}</span>
      </div>
      <div className="strip trend-segs">
        {trend.segments.map((s) => (
          <span
            key={s.startYear}
            className={`chip trend-seg${now && s === now.segment ? " on" : ""}${s.trough ? " trough" : ""}`}
          >
            {z(s.ganZhi)} {s.startYear}–{s.endYear} · {t(THEME_KEY[s.theme])}
            {s.trough ? ` · ${t("trend.trough")}` : ""}
          </span>
        ))}
      </div>
      <p className="trend-next">
        {trend.nextTurn
          ? t("trend.nextTurn", {
              year: trend.nextTurn.startYear,
              gz: z(trend.nextTurn.ganZhi),
              theme: t(THEME_KEY[trend.nextTurn.theme]),
            })
          : t("trend.noTurn")}
      </p>
      <details className="trend-method">
        <summary>{t("fortune.evidence")}</summary>
        <p>{t("trend.method")}</p>
      </details>
      {onAsk ? (
        <button type="button" className="btn secondary block trend-ask" onClick={onAsk}>
          {t("trend.askAi")}
        </button>
      ) : null}
    </div>
  );
}

/** 決策占行動卡:時機 / 方向 / 避忌 / 一句結論,術語留返下面盤面。 */
export function ActionCard({ card }: { card: ActionCardData }) {
  const { t } = useLocale();
  const { z } = useScript();
  const timingKey: TKey =
    card.timing === "act" ? "act.timingAct" : card.timing === "probe" ? "act.timingProbe" : "act.timingWait";
  const conclusionKey: TKey =
    card.conclusion === "act" ? "act.act" : card.conclusion === "probe" ? "act.probe" : "act.wait";
  return (
    <div className="card act-card">
      <div className="trend-title">{t("act.title")}</div>
      <div className="act-grid">
        <div className="act-cell">
          <span className="act-k">{t("act.timing")}</span>
          <span className={`act-v act-${card.timing}`}>{t(timingKey)}</span>
        </div>
        <div className="act-cell">
          <span className="act-k">{t("act.direction")}</span>
          <span className="act-v">{t(DIR_KEY[card.direction] ?? "act.dirNone")}</span>
        </div>
        <div className="act-cell act-wide">
          <span className="act-k">{t("act.avoid")}</span>
          <span className="act-v">{card.avoid.length ? card.avoid.map((a) => z(a)).join(" · ") : t("act.none")}</span>
        </div>
      </div>
      <p className="act-conclusion">
        <span className="act-k">{t("act.conclusion")}</span> {t(conclusionKey)}
      </p>
    </div>
  );
}
