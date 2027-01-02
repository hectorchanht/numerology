"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
} from "@floating-ui/react";
import { useSpeech, type SpeechLang } from "@dawn-studio/pronounce";
import { Icon } from "@/components/Icon";
import { useLocale } from "@/lib/i18n";
import { getPack } from "@/lib/localePacks";
import { lookupTerm, termText, markdownTermComponents } from "@/lib/highlightTerms";
import { requestChatAsk, isChatAvailable } from "@/lib/chatJump";
import { go } from "@/lib/nav";
import { aiRequestParts } from "@/lib/aiSettings";
import type { GlossaryFact } from "@/lib/explainGlossary";
import { AiModelNote } from "@/components/AiModelNote";

/* ── 選詞浮動工具列 ─────────────────────────────────────────────
 * 全域監聽文字選取(≥2 字):在選區上方彈出工具列 —
 * [朗讀 廣東話] [朗讀 普通話] [AI 解釋 icon] [釋義 icon(術語才有)]。
 * - 朗讀:零成本裝置端 TTS(@dawn-studio/pronounce)。
 * - AI 解釋:POST /api/explain(用戶自選 provider/模型;預設 Workers AI 走 $2 預算守衛 + KV 緩存),原地 popover 顯示答案,
 *   可一鍵跳去 AI Chat 深入問(主 app 有命盤時才顯示)。
 * - 釋義:命中術語表即顯示一句釋義,免 AI。
 * 定位經 floating-ui:flip + shift 保證永不超出 viewport(POPUP POSITIONING RULE)。
 * 輸入框/按鈕/連結內的選取不觸發;點別處 / Escape / 捲動即關。
 */

type View = "toolbar" | "explain" | "glossary" | null;


const BAR_STYLE: CSSProperties = {
  zIndex: 60,
  display: "flex",
  alignItems: "center",
  gap: 2,
  background: "var(--card)",
  border: "1px solid var(--sep)",
  borderRadius: 12,
  boxShadow: "var(--pop-shadow)",
  padding: 4,
  userSelect: "none",
};

const BTN_STYLE: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  border: "none",
  borderRadius: 8,
  padding: "7px 10px",
  minHeight: 44,
  fontSize: 13,
  lineHeight: 1.2,
  cursor: "pointer",
  background: "transparent",
  color: "var(--label)",
  whiteSpace: "nowrap",
};

const CARD_STYLE: CSSProperties = {
  zIndex: 60,
  width: "min(320px, calc(100vw - 32px))",
  background: "var(--card-2)",
  border: "1px solid var(--sep)",
  borderRadius: 12,
  boxShadow: "var(--pop-shadow)",
  color: "var(--label)",
  fontSize: "0.85rem",
  lineHeight: 1.6,
  overflow: "hidden",
};

function selectedText(): { text: string; rect: DOMRect } | null {
  if (typeof window === "undefined") return null;
  const s = window.getSelection();
  if (!s || s.isCollapsed || s.rangeCount === 0) return null;
  const text = s.toString().trim();
  if (text.length < 2 || text.length > 200) return null;
  const node = s.anchorNode;
  const el = node instanceof Element ? node : node?.parentElement;
  if (!el) return null;
  // 輸入框 / 按鈕 / 連結 / 本工具列內的選取不觸發
  if (
    el.closest(
      "input, textarea, select, [contenteditable], button, a, [data-select-ui]",
    )
  )
    return null;
  const rect = s.getRangeAt(0).getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return { text, rect };
}

/** 標明呢段出自本站術語表,唔係模型寫。 */
function GlossaryNote() {
  const { t } = useLocale();
  return (
    <span style={{ flexBasis: "100%", display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--label-2)" }}>
      <Icon name="book" small />
      {t("select.fromGlossary")}
    </span>
  );
}

export function SelectionToolbar() {
  const { t, locale } = useLocale();
  const { speak, stop, isPlaying, currentLang } = useSpeech();
  const [sel, setSel] = useState<{ text: string } | null>(null);
  const [view, setView] = useState<View>(null);
  const [answer, setAnswer] = useState("");
  /** 答案出自本站術語表(唔係模型寫):標明來源,唔顯示模型同「重新生成」。 */
  const [fromGlossary, setFromGlossary] = useState(false);
  /** 選中句子入面嘅術語釋義原文:顯示喺模型答案上面。 */
  const [facts, setFacts] = useState<GlossaryFact[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  /** 撳「重新生成」+1:重跑解釋並跳過緩存。 */
  const [regen, setRegen] = useState(0);
  const viewRef = useRef<View>(null);
  viewRef.current = view;

  // floating-ui 虛擬錨點:選區 rect(快照,popover 開啟後不再跟選區跑)
  const rectRef = useRef<DOMRect | null>(null);
  const virtualEl = useMemo(
    () => ({
      getBoundingClientRect: () => rectRef.current ?? new DOMRect(),
    }),
    [],
  );
  const { refs, floatingStyles } = useFloating({
    placement: "top",
    strategy: "fixed",
    transform: false, // 卡內仲有 fixed 嘅模型選單;transform 會令佢被 overflow 裁走
    // crossAxis:上下都放唔落(細機長答案)就移返入螢幕,釋義喺最頂,唔可以俾裁走
    middleware: [offset(10), flip({ padding: 8 }), shift({ padding: 8, crossAxis: true })],
    whileElementsMounted: autoUpdate,
  });
  useEffect(() => {
    refs.setReference(virtualEl as unknown as Element);
  }, [refs, virtualEl]);

  const closeAll = useCallback(() => {
    stop();
    setSel(null);
    setView(null);
    setAnswer("");
    setErr("");
    setLoading(false);
    setCopied(false);
  }, [stop]);

  // ── 選取監聽 ──
  useEffect(() => {
    const update = () => {
      // popover 開啟中不搶焦
      if (viewRef.current === "explain" || viewRef.current === "glossary")
        return;
      const hit = selectedText();
      if (!hit) {
        if (viewRef.current === "toolbar") closeAll();
        return;
      }
      rectRef.current = hit.rect;
      setSel({ text: hit.text });
      setRegen(0); // 新選詞:照常用緩存
      setView("toolbar");
    };
    const onMouseUp = () => requestAnimationFrame(update);
    const onTouchEnd = () => window.setTimeout(update, 180); // iOS 選區稍晚才穩定
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.shiftKey) update();
    };
    const onScroll = () => {
      if (viewRef.current === "toolbar") closeAll();
    };
    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("touchend", onTouchEnd);
    document.addEventListener("keyup", onKeyUp);
    document.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [closeAll]);

  // ── popover 關閉規則:點外面 / Escape ──
  useEffect(() => {
    if (view !== "explain" && view !== "glossary") return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (refs.floating.current?.contains(t)) return;
      closeAll();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAll();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [view, refs, closeAll]);

  // ── AI 解釋 ──
  useEffect(() => {
    if (view !== "explain" || !sel) return;
    let dead = false;
    setLoading(true);
    setAnswer("");
    setFromGlossary(false);
    setFacts([]);
    setErr("");
    fetch("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: sel.text, locale, ai: aiRequestParts().ai, ...(regen ? { fresh: true } : {}) }),
    })
      .then(async (r) => {
        const d = (await r.json().catch(() => ({}))) as {
          answer?: string;
          source?: string;
          facts?: GlossaryFact[];
          error?: string;
        };
        if (!r.ok) throw new Error(d.error || t("select.explainFail"));
        return d;
      })
      .then((d) => {
        if (!dead) {
          setAnswer(d.answer ?? "");
          setFromGlossary(d.source === "glossary");
          setFacts(d.facts ?? []);
          setLoading(false);
        }
      })
      .catch((e: unknown) => {
        if (!dead) {
          setErr(e instanceof Error ? e.message : t("select.explainFail"));
          setLoading(false);
        }
      });
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view === "explain" ? sel?.text : null, regen]);

  const toggleSpeak = (lang: SpeechLang) => {
    if (!sel) return;
    if (isPlaying && currentLang === lang) stop();
    else speak(sel.text, lang);
  };

  const openExplain = () => {
    stop();
    setView("explain");
  };

  const openGlossary = () => {
    stop();
    setView("glossary");
  };

  const copyAnswer = async () => {
    try {
      await navigator.clipboard.writeText([...facts.map((f) => `${f.term}\n${f.text}`), answer].join("\n\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* 剪貼簿不可用時靜默 */
    }
  };

  const canJump =
    typeof window !== "undefined" &&
    isChatAvailable() &&
    window.location.pathname === "/";
  const jumpToChat = () => {
    if (!sel) return;
    const q =
      getPack(locale)?.page["解釋「{text}」是什麼意思?"]?.replace("{text}", sel.text) ??
      (locale === "en"
        ? `What does "${sel.text}" mean?`
        : locale === "zhs"
          ? `解释「${sel.text}」是什么意思?`
          : `解釋「${sel.text}」是什麼意思?`);
    requestChatAsk(q);
    go("chat");
    closeAll();
    window.getSelection()?.removeAllRanges();
  };

  if (!sel || !view) return null;

  // 播放中嘅語言:跟單一金色 accent(唔再用藍 / 綠做第二、三種強調色)。
  const speakBtn = (lang: SpeechLang, label: string) => {
    const active = isPlaying && currentLang === lang;
    return (
      <button
        key={lang}
        type="button"
        onClick={() => toggleSpeak(lang)}
        aria-pressed={active}
        aria-label={t("select.readAloudOf", { label })}
        style={{
          ...BTN_STYLE,
          color: active ? "var(--accent-text)" : "var(--label)",
          background: active ? "var(--accent-soft)" : "transparent",
          fontWeight: active ? 600 : 400,
        }}
      >
        <Icon name={active ? "stop" : "volume"} small />
        {label}
      </button>
    );
  };

  // ── 工具列本體 ──
  if (view === "toolbar") {
    const termHit = lookupTerm(sel.text);
    return (
      <div
        ref={refs.setFloating}
        data-select-ui
        style={{ ...BAR_STYLE, ...floatingStyles }}
        onMouseDown={(e) => e.preventDefault()} // 保住選區,免掣先收起
        role="toolbar"
        aria-label={sel.text}
      >
        {speakBtn("zh-HK", t("select.speakCanto"))}
        {speakBtn("zh-TW", t("select.speakMando"))}
        <button type="button" onClick={openExplain} style={BTN_STYLE} aria-label={t("select.explain")} title={t("select.explain")}>
          <Icon name="msg" small />
        </button>
        {termHit ? (
          <button type="button" onClick={openGlossary} style={BTN_STYLE} aria-label={t("select.glossary")} title={t("select.glossary")}>
            <Icon name="book" small />
          </button>
        ) : null}
      </div>
    );
  }

  // ── AI 解釋 / 術語釋義 popover ──
  const isExplain = view === "explain";
  const termDef = !isExplain && sel ? lookupTerm(sel.text) : undefined;
  const title =
    sel.text.length > 18 ? `${sel.text.slice(0, 18)}…` : sel.text;
  return (
    <div
      ref={refs.setFloating}
      data-select-ui
      style={{ ...CARD_STYLE, ...floatingStyles }}
      onMouseDown={(e) => {
        if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); // 自訂模型名輸入框要可以聚焦
      }}
      role="dialog"
      aria-label={title}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "8px 12px",
          borderBottom: "1px solid var(--sep)",
        }}
      >
        <strong style={{ fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6 }}>
          <Icon name={isExplain ? "msg" : "book"} small />
          {title}
        </strong>
        <button
          type="button"
          onClick={closeAll}
          aria-label={t("select.close")}
          style={{
            ...BTN_STYLE,
            padding: "4px 8px",
            color: "var(--label-2)",
          }}
        >
          <Icon name="close" small />
        </button>
      </div>
      <div style={{ padding: "10px 12px", maxHeight: 260, overflowY: "auto" }}>
        {isExplain ? (
          loading ? (
            <span style={{ color: "var(--label-2)" }}>{t("select.explainLoading")}</span>
          ) : err ? (
            <span style={{ color: "var(--accent-text)" }}>{err}</span>
          ) : (
            <>
              {facts.length ? (
                <div data-explain-facts style={{ marginBottom: 12, paddingBottom: 12, borderBottom: "1px solid var(--sep)" }}>
                  {facts.map((f) => (
                    <p key={f.term} style={{ margin: "0 0 8px" }}>
                      <strong>{f.term}</strong>
                      <br />
                      {f.text}
                    </p>
                  ))}
                  <GlossaryNote />
                </div>
              ) : null}
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownTermComponents}>
                {answer}
              </ReactMarkdown>
            </>
          )
        ) : (
          <span>{termDef ? termText(termDef, locale) : null}</span>
        )}
      </div>
      {isExplain && !loading && (err || answer) ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 8,
            padding: "8px 12px",
            borderTop: "1px solid var(--sep)",
          }}
        >
          {fromGlossary ? (
            <GlossaryNote />
          ) : (
            <AiModelNote style={{ flexBasis: "100%" }} />
          )}
          {canJump && !err ? (
            <button
              type="button"
              onClick={jumpToChat}
              style={{
                ...BTN_STYLE,
                background: "var(--accent-soft)",
                color: "var(--accent-text)",
                fontWeight: 600,
                flex: 1,
                justifyContent: "center",
              }}
            >
              {t("select.jumpChat")}
            </button>
          ) : null}
          {err ? null : <button
            type="button"
            onClick={copyAnswer} /* design-lint: skip T28 — 本機剪貼簿寫入,即時完成,已有 ✓ icon 回饋;冇網絡請求 */
            aria-label={copied ? t("select.copied") : t("select.copy")}
            title={copied ? t("select.copied") : t("select.copy")}
            style={{ ...BTN_STYLE, color: "var(--label-2)" }}
          >
            <Icon name={copied ? "check" : "copy"} small />
          </button>}
          {fromGlossary ? null : <button
            type="button"
            onClick={() => setRegen((n) => n + 1)}
            aria-label={t("report.regenShort")}
            title={t("report.regenModel")}
            style={{ ...BTN_STYLE, color: "var(--label-2)" }}
          >
            <Icon name="refresh" small />
          </button>}
        </div>
      ) : null}
    </div>
  );
}
