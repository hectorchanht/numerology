"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { BirthInput } from "@numerology/engine";
import { streamAnswer } from "@/lib/streamClient";
import { aiRequestParts } from "@/lib/aiSettings";
import { useLocale } from "@/lib/i18n";
import { Icon } from "@/components/Icon";
import { AiModelNote, AiModelRegen } from "@/components/AiModelNote";
import { markdownTermComponents } from "@/lib/highlightTerms";
import { onChatAskRequest, takePendingChatAsk } from "@/lib/chatJump";
import { speechLang } from "@/lib/cycle";

interface Turn { role: "user" | "assistant"; content: string }

const SUGGESTION_KEYS = ["chat.sug1", "chat.sug2", "chat.sug3", "chat.sug4"] as const;

/** 命盤對話:就同一命盤追問,建議問題橫向捲動。initialDraft = 四問入口預填(唔自動送出)。 */
export function ChatPanel({ input, initialDraft = "" }: { input: BirthInput; initialDraft?: string }) {
  const { t, locale } = useLocale();
  const [log, setLog] = useState<Turn[]>([]);
  const [draft, setDraft] = useState(initialDraft);
  const [listening, setListening] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const recRef = useRef<{ stop: () => void } | null>(null);
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    setMicOk(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => recRef.current?.stop();
  }, []);
  const toggleMic = () => {
    if (listening) { recRef.current?.stop(); return; }
    const w = window as unknown as Record<string, new () => {
      lang: string; interimResults: boolean; continuous: boolean;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onend: (() => void) | null; onerror: (() => void) | null;
      start: () => void; stop: () => void;
    }>;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = speechLang(locale);
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const text = Array.from(e.results).map((r) => r[0]?.transcript ?? "").join("").trim();
      if (text) setDraft((d) => (d.trim() ? `${d.trim()} ${text}` : text));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    try { rec.start(); } catch { setListening(false); }
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  /** base:問題之前嘅對話(重新生成最後一答時傳入,截走舊答案);fresh 跳過緩存。 */
  const ask = async (question: string, base: Turn[] = log, fresh = false) => {
    const q = question.trim();
    if (!q || busy) return;
    setError("");
    setDraft("");
    const history = base;
    setLog([...history, { role: "user", content: q }, { role: "assistant", content: "" }]);
    setBusy(true);
    try {
      const { ai, systemPrompt } = aiRequestParts();
      await streamAnswer("/api/chat", { input, history, question: q, ai, locale, ...(systemPrompt ? { systemPrompt } : {}), ...(fresh ? { fresh } : {}) }, (full) => {
        setLog((l) => {
          const next = [...l];
          next[next.length - 1] = { role: "assistant", content: full };
          return next;
        });
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : t("chat.fail"));
    } finally {
      setBusy(false);
    }
  };

  // 選詞 popover 的「跳去 AI Chat」:經 chatJump 收到問題即追問。
  const askRef = useRef(ask);
  askRef.current = ask;
  useEffect(
    () =>
      onChatAskRequest(() => {
        const q = takePendingChatAsk();
        if (q) askRef.current(q);
      }),
    [],
  );

  return (
    <div className="chat">
      <h1 className="large">{t("chat.title")}</h1>
      <p className="lede">{t("chat.sub")}</p>

      {log.length === 0 ? (
        <div className="strip">
          {SUGGESTION_KEYS.map((k) => (
            <button key={k} type="button" className="chip" onClick={() => ask(t(k))} disabled={busy}>{t(k)}</button>
          ))}
        </div>
      ) : (
        <div className="chat-log">
          {log.map((t2, i) => (
            <div key={i} className={`bubble ${t2.role}`}>
              {t2.role === "assistant" ? (
                <div className={`prose ${busy && i === log.length - 1 ? "is-streaming" : ""}`}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownTermComponents}>
                    {t2.content || t("chat.thinking")}
                  </ReactMarkdown>
                </div>
              ) : (
                t2.content
              )}
            </div>
          ))}
        </div>
      )}
      {/* 串流逐字唔讀;答完先讀一次(冇 aria-live 喺 log 上) */}
      <span className="sr-only" role="status">{!busy && log.at(-1)?.role === "assistant" ? t("chat.replyDone") : ""}</span>

      {listening ? <p className="muted" role="status">{t("chat.micListening")}</p> : null}
      {error ? <p className="notice" role="alert">{error}</p> : null}

      <form
        className="chat-input"
        onSubmit={(e) => { e.preventDefault(); ask(draft); }}
      >
        <input
          value={draft}
          placeholder={t("chat.placeholder")}
          aria-label={t("chat.placeholder")}
          onChange={(e) => setDraft(e.target.value)}
          disabled={busy}
        />
        {micOk ? (
          <button
            className={`icon-btn mic-btn${listening ? " listening" : ""}`}
            type="button"
            onClick={toggleMic}
            disabled={busy}
            aria-label={listening ? t("chat.micStop") : t("chat.mic")}
            aria-pressed={listening}
            title={listening ? t("chat.micStop") : t("chat.mic")}
          >
            <Icon name={listening ? "stop" : "mic"} />
          </button>
        ) : null}
        <button className="icon-btn solid" type="submit" disabled={busy || !draft.trim()} aria-label={t("chat.ask")}>
          <Icon name="send" />
        </button>
      </form>
      {/* 最後一答完成:可用同一 / 另一模型重答同一條問題 */}
      {!busy && log.length >= 2 && log.at(-1)?.role === "assistant" && log.at(-2)?.role === "user" ? (
        <AiModelRegen onRegen={() => void ask(log.at(-2)!.content, log.slice(0, -2), true)} />
      ) : (
        <AiModelNote />
      )}
    </div>
  );
}
