"use client";

import { useEffect, useState } from "react";
import { SectionBodyView } from "./SectionBody";
import { joinThinking } from "@/lib/thinking";
import {
  listReadings,
  deleteReading,
  deleteSectionVersion,
  clearReadings,
  renameReading,
  onHistoryChanged,
  summarizeInput,
  displayName,
  versionsOf,
  type HistorySection,
  type Reading,
} from "@/lib/history";
import { useLocale, useScript, type TKey } from "@/lib/i18n";
import { getPack } from "@/lib/localePacks";
import { PROVIDER_META } from "@/lib/providerMeta";
import { Icon } from "@/components/Icon";
import { useBusy, busyProps, BusyIcon } from "@/lib/busy";

function fmtTime(ts: number): string {
  const d = new Date(ts);
  const p2 = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

function countSections(r: Reading, prefix: "report:" | "fortune:"): number {
  return Object.keys(r.sections).filter((k) => k.startsWith(prefix)).length;
}

/** 章節顯示順序:報告 7 節行先,大運 6 節跟尾(同生成嗰陣嘅次序一致)。 */
const SECTION_ORDER: string[] = [
  "report:personality", "report:career", "report:wealth", "report:relationship",
  "report:health", "report:luck", "report:advice",
  "fortune:overview", "fortune:dayun", "fortune:review", "fortune:future",
  "fortune:rhythm", "fortune:action",
];

/** 有 AI 版本嘅章節(按固定順序;report 行先、fortune 跟尾,未知 key 排最後)。 */
function versionGroups(r: Reading): { key: string; versions: HistorySection[] }[] {
  const keys = new Set<string>([
    ...Object.keys(r.sections ?? {}),
    ...Object.keys(r.sectionHistory ?? {}),
  ]);
  const groups = [...keys]
    .map((key) => ({ key, versions: versionsOf(r, key) }))
    .filter((g) => g.versions.length > 0);
  const rank = (k: string) => {
    const i = SECTION_ORDER.indexOf(k);
    return i >= 0 ? i : SECTION_ORDER.length;
  };
  return groups.sort((a, b) => rank(a.key) - rank(b.key));
}

const LENS_KEYS: Record<string, TKey> = {
  bazi: "report.lensBazi",
  ziwei: "report.lensZiwei",
  both: "report.lensBoth",
};

/**
 * 歷史記錄:搜尋 + 列表,點擊即恢復命盤 + 已生成的章節(零 API 調用)。
 * 記錄只存在本機 IndexedDB,不上傳。
 */
export function HistoryPanel({ onRestore }: { onRestore: (r: Reading) => void }) {
  const { t, locale } = useLocale();
  const { z } = useScript();
  const summary = (input: Parameters<typeof summarizeInput>[0]) => summarizeInput(input).replace(/[男女]$/, (g) => z(g));
  const [items, setItems] = useState<Reading[]>([]);
  const [q, setQ] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  /** 邊份記錄展開咗 AI 解讀記錄(一次一份)。 */
  const [expandedId, setExpandedId] = useState<string | null>(null);
  /** 邊一版內文展開緊:`${readingId}|${sectionKey}|${at}`,一次一版。 */
  const [viewId, setViewId] = useState<string | null>(null);
  /** 異步動作(IndexedDB 寫入)進行中:按鈕 disabled + 原位 spinner(T28)。 */
  const { busy, run } = useBusy();

  const refresh = () => {
    listReadings()
      .then(setItems)
      .catch(() => setItems([]));
  };

  useEffect(() => {
    refresh();
    return onHistoryChanged(refresh);
  }, []);

  const handleDelete = (id: string) =>
    run(`del:${id}`, async () => {
      await deleteReading(id).catch(() => {});
      refresh();
    });

  const startRename = (r: Reading) => {
    setEditingId(r.id);
    setEditValue(r.name ?? "");
  };

  const saveRename = (id: string) =>
    run(`rename:${id}`, async () => {
      await renameReading(id, editValue).catch(() => {});
      setEditingId(null);
      refresh();
    });

  const handleClear = () => {
    if (!window.confirm(t("history.clearConfirm"))) return;
    void run("clear", async () => {
      await clearReadings().catch(() => {});
      refresh();
    });
  };

  const handleDeleteVersion = (r: Reading, key: string, at: number) => {
    if (!window.confirm(t("history.deleteVersionConfirm"))) return;
    void run(`ver:${r.id}|${key}|${at}`, async () => {
      await deleteSectionVersion(r.id, key, at).catch(() => {});
      refresh();
    });
  };

  /** 版本來源一行:provider(短名或原 id) · model(空白就唔顯示) · 視角。 */
  const versionSource = (v: HistorySection): string => {
    const meta = PROVIDER_META.find((p) => p.name === v.provider);
    const prov = meta ? t(meta.shortKey) : v.provider;
    const parts = [prov];
    if (v.model?.trim()) parts.push(v.model.trim());
    const lensKey = LENS_KEYS[v.lens];
    if (lensKey) parts.push(t(lensKey));
    return parts.join(" · ");
  };

  /** 章節標題:`報告 · 性格特質`(key 前綴揀返 tab 名,後半揀 seg.* label)。 */
  const sectionTitle = (key: string): string => {
    const [prefix, seg] = key.split(":", 2);
    const group = prefix === "fortune" ? t("tab.fortune") : t("tab.report");
    const segKey = `seg.${seg}` as TKey;
    const segLabel = t(segKey);
    return `${group} · ${segLabel === segKey ? (seg ?? key) : segLabel}`;
  };

  const needle = q.trim().toLowerCase();
  const shown = needle
    ? items.filter((r) => `${r.name ?? ""} ${summarizeInput(r.input)} ${r.chart?.bazi?.lunarDate ?? ""}`.toLowerCase().includes(needle))
    : items;

  // .split:手機 display:contents(版面不變);桌面左欄搜尋/說明、右欄列表。
  return (
    <div className="split split-hist">
      <div className="split-a">
        <label className="search">
          <Icon name="search" small />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("history.search")} aria-label={t("history.search")} />
        </label>
      </div>

      <div className="split-main">
        {items.length === 0 ? (
          <div className="card empty">
            <Icon name="history" />
            <div className="empty-t">{t("history.empty")}</div>
          </div>
        ) : shown.length === 0 ? (
          <p className="note">{t("history.noMatch")}</p>
        ) : (
          <div className="list hist">
            {shown.map((r) => {
              const rep = countSections(r, "report:");
              const fot = countSections(r, "fortune:");
              const named = Boolean(r.name?.trim());
              const editing = editingId === r.id;
              const groups = versionGroups(r);
              const totalVersions = groups.reduce((n, g) => n + g.versions.length, 0);
              const expanded = expandedId === r.id;
              return (
                <div className={`row hist-row${expanded ? " open" : ""}`} key={r.id}>
                  {editing ? (
                    <>
                      <input
                        type="text"
                        aria-label={t("history.rename")}
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void saveRename(r.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        placeholder={t("history.namePh")}
                        maxLength={20}
                        autoFocus
                        style={{ flex: 1, minWidth: 0 }}
                      />
                      <button
                        type="button"
                        className="btn"
                        onClick={() => void saveRename(r.id)}
                        {...busyProps(busy(`rename:${r.id}`))}
                        aria-label={t("history.save")}
                        title={t("history.save")}
                      >
                        <BusyIcon busy={busy(`rename:${r.id}`)} small>
                          <Icon name="check" small />
                        </BusyIcon>
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => setEditingId(null)}
                        aria-label={t("history.cancel")}
                        title={t("history.cancel")}
                      >
                        <Icon name="close" small />
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="hist-main" onClick={() => onRestore(r)}>
                        <span className="avatar" aria-hidden="true">{z(r.input.gender)}</span>
                        <span className="lbl hist-text">
                          <span className="hist-name">{displayName(r)}</span>
                          <span className="sub">
                            {named ? `${summary(r.input)} · ` : ""}{getPack(locale) && r.chart?.bazi?.lunarDate ? t("daily.lunar", { date: z(r.chart.bazi.lunarDate) }) : z(r.chart?.bazi?.lunarDate)}
                          </span>
                          <span className="hist-meta">
                            <span className="when">{fmtTime(r.updatedAt)}</span>
                            {rep || fot ? (
                              <span className="badges">
                                {rep ? <span className="tag">{t("history.reportBadge", { n: rep })}</span> : null}
                                {fot ? <span className="tag">{t("history.fortuneBadge", { n: fot })}</span> : null}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </button>
                      {groups.length > 0 ? (
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => {
                            setExpandedId(expanded ? null : r.id);
                            setViewId(null);
                          }}
                          aria-label={`${t("history.versions")} (${totalVersions})`}
                          aria-expanded={expanded}
                          title={t("history.versions")}
                        >
                          <Icon name="file" small />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => startRename(r)}
                        aria-label={t("history.rename")}
                      >
                        <Icon name="edit" small />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => void handleDelete(r.id)}
                        {...busyProps(busy(`del:${r.id}`))}
                        aria-label={t("history.delete")}
                      >
                        <BusyIcon busy={busy(`del:${r.id}`)} small>
                          <Icon name="trash" small />
                        </BusyIcon>
                      </button>
                      {expanded && groups.length > 0 ? (
                        <div className="hist-vers">
                          <div className="hist-vers-title">{t("history.versions")}</div>
                          {groups.map((g) => (
                            <div className="hist-ver-group" key={g.key}>
                              <div className="hist-ver-seg">{sectionTitle(g.key)}</div>
                              {g.versions.map((v, i) => {
                                const vid = `${r.id}|${g.key}|${v.at}`;
                                const viewing = viewId === vid;
                                return (
                                  <div className="hist-ver" key={`${v.at}-${i}`}>
                                    <div className="hist-ver-line">
                                      <span className="hist-ver-meta">
                                        <span>{versionSource(v)}</span>
                                        {i === 0 ? <span className="tag">{t("history.versionCurrent")}</span> : null}
                                        <span className="when">{fmtTime(v.at)}</span>
                                      </span>
                                      <span className="hist-ver-actions">
                                        <button
                                          type="button"
                                          className="btn soft"
                                          aria-expanded={viewing}
                                          aria-label={viewing ? t("history.hideVersion") : t("history.viewVersion")}
                                          title={viewing ? t("history.hideVersion") : t("history.viewVersion")}
                                          onClick={() => setViewId(viewing ? null : vid)}
                                        >
                                          <Icon name="eye" small />
                                        </button>
                                        <button
                                          type="button"
                                          className="btn soft danger"
                                          aria-label={t("history.deleteVersion")}
                                          title={t("history.deleteVersion")}
                                          onClick={() => handleDeleteVersion(r, g.key, v.at)}
                                          {...busyProps(busy(`ver:${vid}`))}
                                        >
                                          <BusyIcon busy={busy(`ver:${vid}`)} small>
                                            <Icon name="trash" small />
                                          </BusyIcon>
                                        </button>
                                      </span>
                                    </div>
                                    {viewing ? (
                                      <div className="hist-ver-body">
                                        {/* 同直播章節完全同一套版面:思考折疊 → TL;DR 卡 → 正文分塊
                                            (SectionBodyView;舊版本冇 thinking 就冇折疊塊)。 */}
                                        <SectionBodyView md={joinThinking(v.thinking, v.markdown)} />
                                      </div>
                                    ) : null}
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="split-b">
        <p className="note">{t("history.restoreNote")}</p>

        {items.length > 0 ? (
          <button
            type="button"
            className="btn secondary block danger-text"
            onClick={handleClear}
            {...busyProps(busy("clear"))}
            aria-label={t("history.clear")}
            title={t("history.clear")}
          >
            <BusyIcon busy={busy("clear")}>
              <Icon name="trash" />
            </BusyIcon>
          </button>
        ) : null}
      </div>
    </div>
  );
}
