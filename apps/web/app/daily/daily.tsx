"use client";

import { phrase } from "@/lib/localePacks";
import { useEffect, useMemo, useRef, useState } from "react";
import { Solar } from "lunar-javascript";
import Link from "next/link";
import { useLocale, useScript, type TKey } from "@/lib/i18n";
import { listReadings, type Reading } from "@/lib/history";
import { personalDaily } from "@/lib/cycle";
import { Icon } from "@/components/Icon";
import { renderShareCardPng, savePosterPng } from "@/lib/posterExport";
import { type ShareCardModel } from "@/lib/shareCard";
import { SITE_BASE } from "@/lib/yijingSite";

/** 十二生肖(地支序) */
const SHENGXIAO = ["鼠", "牛", "虎", "兔", "龍", "蛇", "馬", "羊", "猴", "雞", "狗", "豬"] as const;
/** 時辰地支(早子時起,與 getTimes() 13 項對應) */
const TIME_ZHI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥", "子"] as const;
const TIME_RANGE = [
  "23:00-01:00", "01:00-03:00", "03:00-05:00", "05:00-07:00", "07:00-09:00", "09:00-11:00",
  "11:00-13:00", "13:00-15:00", "15:00-17:00", "17:00-19:00", "19:00-21:00", "21:00-23:00", "23:00-01:00",
] as const;

const DATE_LOCALE = { zht: "zh-HK", zhs: "zh-CN", en: "en-US", ja: "ja-JP", ko: "ko-KR" } as const;
const TIP_TKEY = ["daily.tip0", "daily.tip1", "daily.tip2", "daily.tip3", "daily.tip4"] as const;

export default function DailyTool() {
  const { locale, t } = useLocale();
  const { z } = useScript();
  const cardRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  /** 本機最新命盤(undefined = 未讀完,null = 冇盤 → 通用黃曆 + 引導排盤) */
  const [reading, setReading] = useState<Reading | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    listReadings()
      .then((rs) => { if (alive) setReading(rs[0] ?? null); })
      .catch(() => { if (alive) setReading(null); });
    return () => { alive = false; };
  }, []);

  const d = useMemo(() => {
    const now = new Date();
    const lunar = Solar.fromDate(now).getLunar();
    const yi = lunar.getDayYi();
    const ji = lunar.getDayJi();
    const chongDesc: string = lunar.getDayChongDesc(); // 如 "(甲子)鼠"
    const chongSx = chongDesc.replace(/.*\)/, "");
    const sha: string = lunar.getDaySha();
    const dayGZ: string = lunar.getDayInGanZhiExact();
    const times = lunar.getTimes();
    const ranked = times
      .map((tm, i) => ({ i, yi: tm.getYi() as string[], ji: tm.getJi() as string[] }))
      .sort((a, b) => b.yi.length - a.yi.length || a.ji.length - b.ji.length);
    // 取宜最多嘅兩個唔同時辰
    const best: { zhi: string; range: string; yi: string[] }[] = [];
    for (const r of ranked) {
      const zh = TIME_ZHI[r.i]!;
      if (best.some((b) => b.zhi === zh)) continue;
      best.push({ zhi: zh, range: TIME_RANGE[r.i]!, yi: r.yi });
      if (best.length >= 2) break;
    }
    // 生肖小貼士:沖到的宜靜守,其餘按日序輪換
    const dayIdx = now.getDate() + now.getMonth() * 31;
    const tips = SHENGXIAO.map((sx, i) =>
      sx === chongSx ? t("daily.sxClash") : t(TIP_TKEY[(dayIdx + i) % 5]!),
    );
    return { now, lunar, yi, ji, chongSx, sha, dayGZ, best, tips };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  const dateStr = d.now.toLocaleDateString(DATE_LOCALE[locale], {
    month: "long", day: "numeric", weekday: "long",
  });

  const shareUrl = `${SITE_BASE}/daily`;

  const buildCard = (): ShareCardModel => ({
    title: t("daily.title"),
    heroName: dateStr,
    heroValue: z(d.yi[0] ?? "—"),
    heroUnit: t("daily.heroBest"),
    heroNote: `${t("daily.heroAvoid")}: ${(d.ji.slice(0, 3) as string[]).map((x) => z(x)).join(" ")}`,
    rows: [
      { label: t("daily.yi"), value: (d.yi.slice(0, 4) as string[]).map((x) => z(x)).join(" ") },
      { label: t("daily.ji"), value: (d.ji.slice(0, 4) as string[]).map((x) => z(x)).join(" ") },
      {
        label: t("daily.chongSha"),
        value: t("daily.clashNote", { chong: z(d.chongSx) }) + ` · ${t("daily.jishi")}${z(d.best[0]?.zhi ?? "")}`,
      },
    ],
    disclaimer: t("daily.disclaimer"),
    cta: t("daily.cta"),
    url: shareUrl.replace("https://", ""),
    brand: t("app.title"),
  });

  const onDownload = async () => {
    if (!cardRef.current || busy) return;
    setBusy(true);
    try {
      const blob = await renderShareCardPng(buildCard(), cardRef.current);
      await savePosterPng(blob, `daily-${d.now.getFullYear()}-${d.now.getMonth() + 1}-${d.now.getDate()}.png`);
    } finally {
      setBusy(false);
    }
  };

  const onCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* 剪貼簿被拒,唔理 */
    }
  };

  return (
    <div ref={cardRef}>
      <h1 className="large">{t("daily.title")}</h1>
      <p className="muted" style={{ margin: "4px 0 4px" }}>{dateStr} · {phrase("{d}日", locale, z, { d: z(d.dayGZ) })}</p>
      <p className="muted" style={{ margin: "0 0 16px" }}>
        {t("daily.lunar", { date: z(d.lunar.toString()) })}
      </p>

      {reading ? (() => {
        const b = reading.chart.bazi;
        const pd = personalDaily({
          dayGanZhi: d.dayGZ,
          dayMaster: b.dayMaster,
          useGods: b.tiaohou.useGods,
          natalDayZhi: b.fourPillars.day.zhi,
          natalYearZhi: b.fourPillars.year.zhi,
        });
        const toneKey = (x: string) => `daily.${x}${pd.tone === "push" ? "Push" : pd.tone === "hold" ? "Hold" : "Steady"}` as TKey;
        const relKey = (`daily.rel${pd.relation === "none" ? "None" : pd.relation[0]!.toUpperCase() + pd.relation.slice(1)}`) as TKey;
        return (
          <div className="card daily-personal">
            <div className="trend-head">
              <span className="trend-title">{t("daily.personal")}</span>
              <span className="tag trend-now-tag">{phrase("{d}日", locale, z, { d: z(d.dayGZ) })}</span>
            </div>
            <p className="muted" style={{ margin: "4px 0 0" }}>
              {t("daily.forChart", { dm: z(b.dayMaster), ug: z(b.tiaohou.useGods.join("、")) })}
            </p>
            <p className="trend-now">{t(toneKey("tone"))}</p>
            <p style={{ margin: "4px 0" }}>{t(relKey)}</p>
            <p style={{ margin: "4px 0", color: "var(--ok-text)", fontWeight: 600 }}>{t(toneKey("do"))}</p>
            <p style={{ margin: "4px 0", color: "var(--warn-text)", fontWeight: 600 }}>{t(toneKey("avoid"))}</p>
            <p className="muted" style={{ margin: "6px 0 0" }}>
              {t("daily.jishi")} {d.best.map((x) => `${phrase("{z}時", locale, z, { z: z(x.zhi) })} ${x.range}`).join(" · ")}
            </p>
          </div>
        );
      })() : reading === null ? (
        <div className="card daily-personal">
          <p style={{ margin: "0 0 10px" }}>{t("daily.noChart")}</p>
          <Link href="/" className="btn block">{t("daily.goChart")}</Link>
        </div>
      ) : null}

      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ fontWeight: 700, color: "var(--ok-text)", marginBottom: 8 }}>
          {t("daily.yi")} · {(d.yi as string[]).map((x) => z(x)).join(" ")}
        </div>
        <div style={{ fontWeight: 700, color: "var(--warn-text)" }}>
          {t("daily.ji")} · {(d.ji as string[]).map((x) => z(x)).join(" ")}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 6 }}>
          <span className="muted">{t("daily.chongSha")}</span>
          <span>{t("daily.clashNote", { chong: z(d.chongSx) })} · {phrase("煞{d}", locale, z, { d: z(d.sha) })}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
          <span className="muted">{t("daily.jishi")}</span>
          <span>
            {d.best.map((b) => `${phrase("{z}時", locale, z, { z: z(b.zhi) })} ${b.range}`).join(" · ")}
          </span>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 10 }}>{t("daily.shengxiao")}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          {SHENGXIAO.map((sx, i) => {
            const clash = sx === d.chongSx;
            return (
              <div
                key={sx}
                style={{
                  padding: "8px 6px",
                  textAlign: "center",
                  borderRadius: 12,
                  background: "var(--card-2)",
                  boxShadow: clash ? "inset 0 0 0 1px var(--warn-text)" : undefined,
                }}
              >
                <div style={{ fontWeight: 700 }}>
                  {z(sx)}
                  {clash && (
                    <span
                      className="tag warn"
                      style={{ marginLeft: 6 }}
                    >
                      {t("daily.clashTag")}
                    </span>
                  )}
                </div>
                <div className="muted" style={{ marginTop: 2 }}>{d.tips[i]}</div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="muted" style={{ margin: "4px 2px 14px" }}>{t("daily.disclaimer")}</p>

      <div className="btn-row" style={{ marginBottom: 24 }}>
        <button type="button" className="btn" disabled={busy} onClick={onDownload} aria-label={busy ? t("name.downloading") : t("daily.download")} title={busy ? t("name.downloading") : t("daily.download")} aria-busy={busy}>
          <Icon name="download" />
        </button>
        <button type="button" className="btn secondary" onClick={onCopyLink} aria-label={copied ? t("daily.copied") : t("daily.copyLink")} title={copied ? t("daily.copied") : t("daily.copyLink")}>
          <Icon name={copied ? "check" : "link"} />
        </button>
      </div>
      <span className="sr-only" role="status" aria-live="polite">{copied ? t("daily.copied") : ""}</span>
    </div>
  );
}
