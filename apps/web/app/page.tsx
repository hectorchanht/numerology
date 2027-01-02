"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { BirthInput, ChartResult, FortuneAnalysis } from "@numerology/engine";
import type { BirthFormValue } from "@/lib/formTypes";
import { useLocale, STRINGS, type TKey, useScript } from "@/lib/i18n";
import { getPack } from "@/lib/localePacks";
import { go, goBack, goAi, setAiView, useAiView, useNav, type AiView, type Screen } from "@/lib/nav";
import { setChatAvailable } from "@/lib/chatJump";
import { currentLuckStep } from "@/lib/ganzhi";
import { yjT } from "@/lib/yijingStrings";
import { BirthForm } from "@/components/BirthForm";
import { ZiweiBoard } from "@/components/ZiweiBoard";
import { BaziTable } from "@/components/BaziTable";
import { BaziDetail } from "@/components/BaziDetail";
import { StreamedReport } from "@/components/StreamedReport";
import { ChatPanel } from "@/components/ChatPanel";
import { TimeInferPanel } from "@/components/TimeInferPanel";
import { SettingsPanel } from "@/components/SettingsPanel";
import { HistoryPanel } from "@/components/HistoryPanel";
import { YijingHistoryPanel } from "@/components/YijingHistoryPanel";
import { FortuneTimeline } from "@/components/FortuneTimeline";
import { LifeTrend } from "@/components/CycleCards";
import { FOUR_QUESTION_IDS, parseFourQuestion, fourQuestionHref, type FourQuestionId } from "@/lib/cycle";
import { FortuneDayun, FortuneYears, FortuneRhythm } from "@/components/FortuneSections";
import { ChartSummary, WuxingChart } from "@/components/Charts";
import { SectionBasis } from "@/components/SectionBasis";
import { CrossSystemCard } from "@/components/CrossSystemCard";
import { CycleCard } from "@/components/CycleCard";
import { LoreCard } from "@/components/LoreCard";
import { CalendarCard } from "@/components/CalendarCard";
import { Icon } from "@/components/Icon";
import { EmptyChart, ScreenNav, Seg } from "@/components/ui";
import { loadAi } from "@/lib/aiSettings";
import { repairFortuneMarkdown } from "@/lib/fortuneRepair";
import { upsertReading, saveSection, getReading, readingId, type Reading } from "@/lib/history";
import { joinThinking } from "@/lib/thinking";

const CREED_EN = "Dawn's apps are built by one creator, for himself first and for everyone, free — no ads, no data selling, basics free forever.";

type Mode = "known" | "infer";
type Sys = "bazi" | "ziwei";
type Restored = {
  report: Record<string, string> | null;
  fortune: Record<string, string> | null;
  /** 各組最新章節嘅生成視角(舊記錄冇就 null)。 */
  reportLens: string | null;
  fortuneLens: string | null;
};

/** 跨 client 路由保留當前命盤(去 /poster、/yijing 再返嚟唔使重排)。 */
let kept: { input: BirthInput; chart: ChartResult } | null = null;

/** 歷史記錄 → 兩份報告的已存章節(冇就 null,保持未生成狀態)。 */
function sectionsOf(r: Reading): Restored {
  const report: Record<string, string> = {};
  const fortune: Record<string, string> = {};
  let reportLens: string | null = null;
  let fortuneLens: string | null = null;
  for (const [k, s] of Object.entries(r.sections)) {
    if (k.startsWith("report:")) reportLens ??= s.lens || null;
    else if (k.startsWith("fortune:")) fortuneLens ??= s.lens || null;
    // 思考同正文分開存;還原顯示嗰陣併返埋俾 SectionBody 重新分拆(折疊置頂)。
    // 舊記錄冇 thinking → joinThinking 原樣返正文,零影響。
    if (k.startsWith("report:")) report[k.slice("report:".length)] = joinThinking(s.thinking, s.markdown);
    else if (k.startsWith("fortune:")) fortune[k.slice("fortune:".length)] = joinThinking(s.thinking, s.markdown);
  }
  return {
    report: Object.keys(report).length ? report : null,
    fortune: Object.keys(fortune).length ? fortune : null,
    reportLens,
    fortuneLens,
  };
}

/** SEO:FAQ 結構化資料(同下面可見 FAQ 內容一致,畀 Google 拎 rich result)。 */
const FAQ_JSONLD = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [1, 2, 3, 4, 5].map((n) => ({
    "@type": "Question",
    name: STRINGS.zht[`intro.q${n}` as TKey],
    acceptedAnswer: {
      "@type": "Answer",
      text: STRINGS.zht[`intro.a${n}` as TKey],
    },
  })),
});

export default function Home() {
  const { t, locale } = useLocale();
  const { z } = useScript();
  const { screen } = useNav();
  const aiView = useAiView();
  const [mode, setMode] = useState<Mode>("known");
  /** 推算時辰 panel 第一次打開先 mount(佢讀本機 AI 設定,SSR 唔好渲染),之後保持 mounted 唔丟資料。 */
  const [inferMounted, setInferMounted] = useState(false);
  useEffect(() => { if (mode === "infer") setInferMounted(true); }, [mode]);
  /** 歷史版分頁:命盤歷史 / 占卦歷史(兩 panel 保持 mounted,切換唔丟搜尋狀態)。 */
  const [histTab, setHistTab] = useState<"chart" | "yijing">("chart");
  const [sys, setSys] = useState<Sys>("bazi");
  const [input, setInput] = useState<BirthInput | null>(() => kept?.input ?? null);
  const [chart, setChart] = useState<ChartResult | null>(() => kept?.chart ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  /** 從歷史記錄恢復的章節正文(sectionKey → markdown),分 report/fortune 兩組。 */
  const [restored, setRestored] = useState<Restored | null>(null);
  /** 命盤頁「生成 AI 解讀」:遞增 → 報告開始生成。 */
  const [reportStart, setReportStart] = useState(0);
  /** 四問入口(?q=trough|career|move|turn):URL = state,深連結/refresh 可重現。 */
  const [fourQ, setFourQ] = useState<FourQuestionId | null>(null);
  useEffect(() => {
    const read = () => setFourQ(parseFourQuestion(new URLSearchParams(window.location.search).get("q")));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  const pickFour = (id: FourQuestionId) => {
    setFourQ(id);
    try { window.history.pushState(null, "", fourQuestionHref(id)); } catch { /* ignore */ }
    if (kept) goAi("fortune");
  };

  useEffect(() => {
    kept = input && chart ? { input, chart } : null;
  }, [input, chart]);

  // 由子路由返嚟:從本機歷史補返已生成的章節。
  useEffect(() => {
    if (!kept) return;
    readingId(kept.input)
      .then(getReading)
      .then((r) => { if (r) setRestored(sectionsOf(r)); })
      .catch(() => {});
  }, []);

  // 分段並行:key 對應引擎 REPORT_SEGMENTS / FORTUNE_SEGMENTS。
  const REPORT_SEGS = [
    { key: "personality", label: t("seg.personality") },
    { key: "career", label: t("seg.career") },
    { key: "wealth", label: t("seg.wealth") },
    { key: "relationship", label: t("seg.relationship") },
    { key: "health", label: t("seg.health") },
    { key: "luck", label: t("seg.luck") },
    { key: "crosssystem", label: t("seg.crosssystem") },
    { key: "advice", label: t("seg.advice") },
  ] as const;

  const FORTUNE_SEGS = [
    { key: "overview", label: t("seg.overview") },
    { key: "dayun", label: t("seg.dayun") },
    { key: "review", label: t("seg.review") },
    { key: "future", label: t("seg.future") },
    { key: "rhythm", label: t("seg.rhythm") },
    { key: "action", label: t("seg.action") },
  ] as const;

  const onSubmit = async (birth: BirthFormValue) => {
    setLoading(true);
    setError("");
    try {
      // 名只係本機歷史用,不入 POST body。
      const { name, ...postBody } = birth;
      const res = await fetch("/api/chart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(postBody),
      });
      const data = (await res.json()) as { chart?: ChartResult; error?: string };
      if (!res.ok || !data.chart) throw new Error(data.error ?? t("chart.errorFallback"));
      setChart(data.chart);
      // 用服務端解析後的陽曆輸入(農曆已轉換),供後續報告/對話複用
      setInput(data.chart.input);
      setRestored(null);
      // 存入本機歷史(保留已有章節,只更新命盤/時間;有名就寫入,留空保留舊名)。
      upsertReading({ input: data.chart.input, locale, chart: data.chart, name }).catch(() => {});
      // 四問入口入嚟:直接去走勢線答問題,唔好停喺命盤表。
      goAi(fourQ ? "fortune" : "chart");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("chart.errorFallback"));
    } finally {
      setLoading(false);
    }
  };

  /** 從歷史記錄恢復:命盤 + 已生成的章節即時顯示,零 API 調用。view = 解讀版落點 view(預設命盤)。 */
  const handleRestore = (r: Reading, view: AiView = "chart") => {
    setMode("known");
    setError("");
    setInput(r.input);
    setChart(r.chart);
    setRestored(sectionsOf(r));
    // 頂返做最新一條,令「命盤海報」(取最新記錄)同畫面一致;已存章節照留。
    upsertReading({ input: r.input, locale, chart: r.chart }).catch(() => {});
    goAi(view);
  };

  /** 某節成功生成 → 存入本機歷史(帶當時的 lens/provider/model)。 */
  const handleSectionDone =
    (endpoint: "report" | "fortune") =>
    (segKey: string, markdown: string, lens: string, thinking?: string) => {
      if (!input) return;
      const s = loadAi();
      saveSection(input, `${endpoint}:${segKey}`, {
        markdown,
        thinking,
        lens,
        provider: s.provider,
        model: s.model.trim(),
        at: Date.now(),
      }).catch(() => {});
    };

  const ready = chart && input ? { chart, input } : null;
  // 選詞 popover 的「跳去 AI Chat」掣只在有可用命盤時出現。
  const hasReady = !!ready;
  useEffect(() => {
    setChatAvailable(hasReady);
    return () => setChatAvailable(false);
  }, [hasReady]);
  const nowLuck = chart ? currentLuckStep(chart.bazi) : undefined;
  /** 確定性運勢數據(無 AI 調用):渲染前修復小標題數字與紫微大限:無(含舊緩存文本)。 */
  const [fortuneJson, setFortuneJson] = useState<FortuneAnalysis | null>(null);
  const inputKey = input ? JSON.stringify(input) : null;
  useEffect(() => {
    if (!inputKey) {
      setFortuneJson(null);
      return;
    }
    let dead = false;
    fetch("/api/fortune/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!dead) setFortuneJson(d?.fortune ?? null);
      })
      .catch(() => {
        if (!dead) setFortuneJson(null);
      });
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputKey]);
  // narrow:桌面用窄欄(設定、對話),其餘畫面用全寬多欄。
  const show = (s: Screen, narrow?: boolean) => ({ className: narrow ? "screen narrow" : "screen", hidden: screen !== s });

  /**
   * 切換解讀 view:原本嘅 tab 喺被隱藏嘅 view 入面,焦點會跌落 body,
   * 所以切換後將焦點移去新 view 嘅當前 tab(鍵盤 / 讀屏唔會迷路)。
   */
  const switchAiView = (v: AiView) => {
    setAiView(v);
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-ai-view="${v}"] [role="tab"][aria-selected="true"]`)?.focus(),
    );
  };

  /** 解讀版內三 view 切換(命盤 / 報告 / 大運),三個 view 共用同一控制。 */
  const aiSeg = (
    <Seg
      tabs
      value={aiView}
      onChange={switchAiView}
      label={t("tab.ai")}
      options={[
        { value: "chart", label: t("tab.chart") },
        { value: "report", label: t("tab.report") },
        { value: "fortune", label: t("tab.fortune") },
      ]}
    />
  );
  // .split / .split-*:手機 display:contents(版面不變),桌面變多欄 grid。
  return (
    <>
      {/* ============ 起盤 ============ */}
      <section {...show("home")} aria-label={t("tab.home")}>
        <ScreenNav />
        <div className="split split-home">
          <div className="split-a">
            <h1 className="large">{t("form.title")}</h1>
            <p className="lede">{t("home.lede")}</p>

            <h2 className="group-title">{t("four.title")}</h2>
            <p className="muted" style={{ margin: "0 0 4px" }}>{t("four.sub")}</p>
            <div className="four-grid">
              {FOUR_QUESTION_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  className={`btn choice framed four-btn${fourQ === id ? " on" : ""}`}
                  aria-pressed={fourQ === id}
                  onClick={() => pickFour(id)}
                >
                  {t(`four.${id}` as TKey)}
                </button>
              ))}
            </div>
            {fourQ && !ready ? (
              <p className="notice" role="status">{t("four.pending", { q: t(`four.${fourQ}` as TKey) })}</p>
            ) : null}

            {/* 點用:擺喺 lede 下面,入嚟即睇到點玩,唔使碌落去搵 */}
            <h2 className="intro-sub">{t("intro.stepsTitle")}</h2>
            <ol className="intro-steps">
              <li>{t("intro.s1")}</li>
              <li>{t("intro.s2")}</li>
              <li>{t("intro.s3")}</li>
            </ol>

            {/* 河圖洛書:hero 特色卡,九宮格視覺,桌面左欄唔再留白 */}
            <Link href="/yijing/academy/hetu-luoshu" className="hero-hetu">
              <div className="hetu-grid" aria-hidden="true">
                {[4, 9, 2, 3, 5, 7, 8, 1, 6].map((n) => (
                  <span key={n}>{n}</span>
                ))}
              </div>
              <div className="hetu-text">
                <div className="it">{t("intro.f4t")}<Icon name="chev" small /></div>
                <p>{t("intro.f4d")}</p>
              </div>
            </Link>
          </div>

          <div className="split-main">
            <Seg
              label={t("mode.label")}
              value={mode}
              onChange={setMode}
              options={[
                { value: "known", label: t("mode.knownShort") },
                { value: "infer", label: t("mode.inferShort") },
              ]}
            />

            {/* 兩邊保持 mounted:切換模式唔會清走已填嘅資料 */}
            <div hidden={mode !== "infer"}>
              {inferMounted ? <TimeInferPanel onAdopt={(birth) => { setMode("known"); onSubmit(birth); }} /> : null}
            </div>
            <div hidden={mode !== "known"}>
              <BirthForm loading={loading} onSubmit={onSubmit} />
            </div>

            {error ? <p className="notice" role="alert">{error}</p> : null}
          </div>

          <div className="split-b">
            <p className="disclaimer">
              {t("app.disclaimer1")}<br />
              {t("app.disclaimer2")}
            </p>
          </div>
        </div>

        {/* 介紹:三樣嘢 + FAQ(SEO 可索引內容 + 新手睇得明);點用同河圖洛書已搬上 hero */}
        <div className="intro">
          <h2 className="group-title">{t("intro.title")}</h2>
          <div className="intro-grid">
            <div className="intro-card">
              <div className="it">{t("intro.f1t")}</div>
              <p>{t("intro.f1d")}</p>
            </div>
            <Link href="/yijing" className="intro-card">
              <div className="it">{t("intro.f2t")}<Icon name="chev" small /></div>
              <p>{t("intro.f2d")}</p>
            </Link>
            <Link href="/yijing/academy" className="intro-card">
              <div className="it">{t("intro.f3t")}<Icon name="chev" small /></div>
              <p>{t("intro.f3d")}</p>
            </Link>
          </div>

          <h2 className="group-title">{t("intro.faqTitle")}</h2>
          <div className="faq">
            <details>
              <summary>{t("intro.q1")}</summary>
              <p>{t("intro.a1")}</p>
            </details>
            <details>
              <summary>{t("intro.q2")}</summary>
              <p>{t("intro.a2")}</p>
            </details>
            <details>
              <summary>{t("intro.q3")}</summary>
              <p>{t("intro.a3")}</p>
            </details>
            <details>
              <summary>{t("intro.q4")}</summary>
              <p>{t("intro.a4")}</p>
            </details>
            <details>
              <summary>{t("intro.q5")}</summary>
              <p>{t("intro.a5")}</p>
            </details>
          </div>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: FAQ_JSONLD }}
          />
        </div>

        {/* 核心理念 manifesto */}
        <div className="creed">
          <h2 className="group-title">{t("creed.title")}</h2>
          <ol>
            <li>{t("creed.b1")}</li>
            <li>{t("creed.b2")}</li>
            <li>{t("creed.b3")}</li>
            <li>{t("creed.b4")}</li>
          </ol>
          <p className="creed-signoff">{t("creed.evidence")}</p>
          {locale === "zhs" ? null : (
            <p className="creed-signoff">
              <a href="https://dawnstudio.app/#manifesto">
                {getPack(locale)?.page[CREED_EN] ?? (locale === "en"
                  ? CREED_EN
                  : "Dawn 嘅軟件由一位 creator 為自己而起、畀全世界免費用 — 冇廣告、唔賣數據、基本功能永遠免費。代天而行，願你離苦得樂。")}
              </a>
            </p>
          )}
        </div>
      </section>

      {/* ============ 解讀(命盤 + 報告 + 大運同一版,Seg 分三 view;三 view 保持 mounted,切換唔丟生成/串流狀態) ============ */}
      <section {...show("ai")} aria-label={t("tab.ai")}>
        {ready ? (
          <>
            <div hidden={aiView !== "chart"} data-ai-view="chart" role="tabpanel" aria-label={t("tab.chart")}>
              <h1 className="sr-only">{t("tab.chart")}</h1>
              <ScreenNav eyebrow={t("tab.chart")}>
          {ready ? (
            <Link href="/poster" className="icon-btn" aria-label={t("chart.posterSub")}>
              <Icon name="share" />
            </Link>
          ) : null}
        </ScreenNav>
              {aiSeg}
              <div className="split split-chart">
            <div className="split-main">
              <div className="who">
                <div className="avatar" aria-hidden="true">{z(ready.input.gender)}</div>
                <div>
                  <div className="name">
                    {ready.chart.input.year}-{String(ready.chart.input.month).padStart(2, "0")}-
                    {String(ready.chart.input.day).padStart(2, "0")}{" "}
                    {String(ready.chart.input.hour).padStart(2, "0")}:
                    {String(ready.chart.input.minute ?? 0).padStart(2, "0")} · {z(ready.chart.input.gender)}
                  </div>
                  <div className="meta">
                    {getPack(locale) ? t("daily.lunar", { date: z(ready.chart.bazi.lunarDate) }) : z(ready.chart.bazi.lunarDate)} ·{" "}
                    {ready.chart.meta.trueSolarTimeApplied
                      ? t("chart.corrected", { lon: ready.chart.meta.correction?.longitude ?? "", off: ready.chart.meta.correction?.offsetMinutes ?? "" })
                      : t("chart.notCorrected")}
                    {ready.chart.meta.chinaDST && <> · {t("chart.chinaDST")}</>}
                  </div>
                </div>
              </div>

              {/* 八字四柱:一入命盤就見,唔使揀分頁 */}
              <BaziTable bazi={ready.chart.bazi} />

              <h2 className="group-title">{t("trend.title")}</h2>
              <LifeTrend chart={ready.chart} onAsk={() => go("chat")} />

              {/* 本畫面主行動:排完盤下一步就係 AI 解讀 */}
              <button
                type="button"
                className="btn block"
                onClick={() => { setReportStart((n) => n + 1); switchAiView("report"); window.scrollTo(0, 0); }}
              >
                <Icon name="spark" />
                {t("chart.readCta")}
              </button>

              {/* 一眼睇曬:摘要卡 + 五行圖(確定性數據,零 AI) */}
              <h2 className="group-title">{t("viz.summary")}</h2>
              <ChartSummary chart={ready.chart} />
              <h2 className="group-title">{t("chart.wuxing")}</h2>
              <WuxingChart chart={ready.chart} />
              <h2 className="group-title">{t("cross.title")}</h2>
              <CrossSystemCard chart={ready.chart} />
              <h2 className="group-title">{t("cycle.title")}</h2>
              <CycleCard chart={ready.chart} />
              <h2 className="group-title">{t("lore.title")}</h2>
              <LoreCard chart={ready.chart} />
              <h2 className="group-title">{t("cal.title")}</h2>
              <CalendarCard chart={ready.chart} />

              <Seg
                label={t("chart.sysLabel")}
                value={sys}
                onChange={setSys}
                options={[
                  { value: "bazi", label: t("chart.segBazi") },
                  { value: "ziwei", label: t("chart.segZiwei") },
                ]}
              />

              <div hidden={sys !== "bazi"}>
                <BaziDetail bazi={ready.chart.bazi} />
              </div>
              <div hidden={sys !== "ziwei"}>
                <h2 className="group-title">{t("chart.palacesTitle")}</h2>
                <ZiweiBoard key={JSON.stringify(ready.input)} ziwei={ready.chart.ziwei} input={ready.input} />
                <p className="note">{t("chart.palaceNote")}</p>
              </div>
            </div>

            <div className="split-a">
              <h2 className="group-title">{t("chart.readings")}</h2>
              <div className="list">
                <button type="button" className="row" onClick={() => go("chat")}>
                  <Icon name="msg" className="ic" />
                  <span className="lbl">{t("chat.title")}<span className="sub">{t("chat.sub")}</span></span>
                  <Icon name="chev" small className="chev" />
                </button>
              </div>

              <h2 className="group-title">{t("chart.tools")}</h2>
              <div className="tools">
                <Link href="/name" className="tool">
                  <Icon name="user" />
                  <div><div className="t">{t("name.title")}</div><div className="d">{t("more.nameSub")}</div></div>
                </Link>
                <Link href="/daily" className="tool">
                  <Icon name="sun" />
                  <div><div className="t">{t("daily.title")}</div><div className="d">{t("more.dailySub")}</div></div>
                </Link>
                <Link href="/hepan" className="tool">
                  <Icon name="heart" />
                  <div><div className="t">{t("hepan.title")}</div><div className="d">{t("more.hepanSub")}</div></div>
                </Link>
                <Link href="/qimen" className="tool">
                  <Icon name="compass" />
                  <div><div className="t">{t("qimen.title")}</div><div className="d">{t("more.qimenSub")}</div></div>
                </Link>
                <Link href="/fengshui" className="tool">
                  <Icon name="pin" />
                  <div><div className="t">{t("fengshui.title")}</div><div className="d">{t("more.fengshuiSub")}</div></div>
                </Link>
                <Link href="/yijing" className="tool">
                  <Icon name="hex" />
                  <div><div className="t">{yjT("nav.yijing", locale)}</div><div className="d">{t("chart.yijingSub")}</div></div>
                </Link>
                <Link href="/poster" className="tool">
                  <Icon name="image" />
                  <div><div className="t">{yjT("nav.poster", locale)}</div><div className="d">{t("chart.posterSub")}</div></div>
                </Link>
              </div>
            </div>
          </div>
            </div>

            <div hidden={aiView !== "report"} data-ai-view="report" role="tabpanel" aria-label={t("tab.report")}>
              <h1 className="sr-only">{t("card.chartTitle")}</h1>
              <StreamedReport
                input={ready.input}
                endpoint="/api/report"
                title={t("card.chartTitle")}
                description={t("card.chartDesc")}
                segments={REPORT_SEGS}
                onSectionDone={handleSectionDone("report")}
                restoredSections={restored?.report ?? null}
                restoredLens={restored?.reportLens ?? null}
                onShowChart={() => switchAiView("chart")}
                onAsk={() => go("chat")}
                startSignal={reportStart}
                sectionNotes={{ health: t("app.disclaimer2"), wealth: t("app.disclaimer2") }}
                basis={(k) => <SectionBasis chart={ready.chart} segKey={k} />}
                next={{ label: t("report.nextFortune"), onClick: () => switchAiView("fortune") }}
              >
                {aiSeg}
              </StreamedReport>
            </div>
            <div hidden={aiView !== "fortune"} data-ai-view="fortune" role="tabpanel" aria-label={t("tab.fortune")}>
              <h1 className="sr-only">{t("card.fortuneTitle")}</h1>
              <StreamedReport
                input={ready.input}
                endpoint="/api/fortune"
                title={t("card.fortuneTitle")}
                description={t("card.fortuneDesc")}
                segments={FORTUNE_SEGS}
                onSectionDone={handleSectionDone("fortune")}
                restoredSections={restored?.fortune ?? null}
                restoredLens={restored?.fortuneLens ?? null}
                onShowChart={() => switchAiView("chart")}
                onAsk={() => go("chat")}
                collapsible
                repairText={fortuneJson ? (md) => repairFortuneMarkdown(md, fortuneJson, locale) : undefined}
                renderSectionBody={
                  fortuneJson
                    ? (segKey, md, lens) => {
                        switch (segKey) {
                          case "dayun":
                            return <FortuneDayun md={md} fortune={fortuneJson} lens={lens} />;
                          case "review":
                            return <FortuneYears md={md} fortune={fortuneJson} lens={lens} past />;
                          case "future":
                            return <FortuneYears md={md} fortune={fortuneJson} lens={lens} past={false} />;
                          case "rhythm":
                            return <FortuneRhythm md={md} />;
                          default:
                            return null;
                        }
                      }
                    : undefined
                }
              >
                {aiSeg}
                <LifeTrend chart={ready.chart} onAsk={() => go("chat")} />
                <FortuneTimeline chart={ready.chart} visible={screen === "ai" && aiView === "fortune"} />
                <h2 className="group-title">{t("card.fortuneTitle")}</h2>
              </StreamedReport>
            </div>
          </>
        ) : (
          <>
            <ScreenNav eyebrow={t("tab.ai")} />
            <h1 className="large">{t("ai.pickTitle")}</h1>
            <p className="lede">{t("ai.pickHint")}</p>
            <HistoryPanel
              onRestore={(r) => {
                const restoredSecs = sectionsOf(r);
                handleRestore(r, restoredSecs.report || restoredSecs.fortune ? "report" : "chart");
              }}
            />
            <button type="button" className="btn block" onClick={() => go("home")}>
              <Icon name="home" />
              {t("chart.goHome")}
            </button>
          </>
        )}
      </section>

      {/* ============ 歷史 ============ */}
      <section {...show("history")} aria-label={t("tab.history")}>
        <ScreenNav eyebrow={t("history.privacy")}>
          <button type="button" className="icon-btn" onClick={() => go("home")} aria-label={t("history.new")}>
            <Icon name="plus" />
          </button>
        </ScreenNav>
        <h1 className="large">{t("history.title")}</h1>
        <Seg
          value={histTab}
          onChange={setHistTab}
          label={t("history.title")}
          options={[
            { value: "chart", label: t("history.chartTab") },
            { value: "yijing", label: t("history.yijingTab") },
          ]}
        />
        <div hidden={histTab !== "chart"}>
          <HistoryPanel onRestore={handleRestore} />
        </div>
        <div hidden={histTab !== "yijing"}>
          <YijingHistoryPanel />
        </div>
      </section>

      {/* ============ 設定(齒輪) ============ */}
      <section {...show("settings", true)} aria-label={t("nav.settings")}>
        <ScreenNav eyebrow={t("nav.settings")} onBack={goBack} gear={false} />
        <SettingsPanel />
        <p className="disclaimer">{t("app.disclaimer1")}</p>
      </section>

      {/* ============ 命盤對話 ============ */}
      <section {...show("chat", true)} aria-label={t("chat.title")}>
        <ScreenNav eyebrow={t("tab.chart")} onBack={goBack} gear={false} />
        {ready ? (
          <ChatPanel
            key={`${JSON.stringify(ready.input)}:${fourQ ?? ""}`}
            input={ready.input}
            initialDraft={fourQ ? t(`four.ask${fourQ[0]!.toUpperCase()}${fourQ.slice(1)}` as TKey) : ""}
          />
        ) : <EmptyChart />}
      </section>
    </>
  );
}
