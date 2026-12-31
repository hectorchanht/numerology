"use client";

import { useScript, useLocale } from "@/lib/i18n";
import { ELEMENT_STYLE } from "@/lib/elementColors";
import { yjT, type YijingLocale } from "@/lib/yijingStrings";
import { LESSON_VISUALS, type VisualItem, type VisualPos } from "./visuals";
import * as VISUAL_ICONS from "./visualIcons";

/** 上南下北,同全站九宮圖一致。 */
const GRID: VisualPos[] = ["東南", "南", "西南", "東", "中", "西", "東北", "北", "西北"];

/**
 * 課文開場圖解:入課第一眼係圖,每個圖示下面就係佢自己嗰句口訣。
 * 口訣全部逐字取自本課課文;書中未有明示出處者標「未校」。
 */
export function LessonVisual({ lessonId }: { lessonId: string }) {
  const { zT } = useScript();
  const { locale } = useLocale();
  const loc = locale as YijingLocale;
  const v = LESSON_VISUALS[lessonId];
  if (!v) return null;

  const fromBook = v.items.filter((i) => i.book).length;
  const mixed = fromBook > 0 && fromBook < v.items.length;

  const cell = (it: VisualItem) => {
    const Glyph = it.icon ? VISUAL_ICONS[it.icon] : null;
    const el = it.el ? ELEMENT_STYLE[it.el] : null;
    return (
      <>
        <span
          className="lv-mark"
          data-size={/[☰-☷]/.test(it.mark ?? "") ? "gua" : (it.mark?.length ?? 0) > 1 ? "two" : undefined}
          aria-hidden={Glyph ? true : undefined}
          style={el ? { background: el.bg, color: el.fg, borderColor: el.bd } : undefined}
        >
          {Glyph ? <Glyph size={24} strokeWidth={1.8} /> : zT(it.mark ?? "")}
        </span>
        <span className="lv-words">
          <span className="lv-label">
            {zT(it.label)}
            {mixed && !it.book && <span className="lv-tag">{yjT("academy.memoUnchecked", loc)}</span>}
          </span>
          <span className="lv-memo" data-memo>{zT(it.memo)}</span>
        </span>
      </>
    );
  };

  const List = v.form === "set" || v.form === "versus" || v.form === "grid9" ? "ul" : "ol";
  const note = fromBook === v.items.length ? "academy.memoBook" : mixed ? "academy.memoMixed" : "academy.memoNone";

  return (
    <figure className="card lesson-visual" data-lesson-visual={v.form} aria-label={yjT("academy.visual", loc)}>
      <List className={`lv lv-${v.form}`}>
        {v.form === "grid9"
          ? GRID.map((pos) => {
              const it = v.items.find((i) => i.pos === pos);
              return it ? (
                <li key={pos} data-visual-item>
                  <span className="lv-pos">{zT(pos)}</span>
                  {cell(it)}
                </li>
              ) : (
                <li key={pos} className="lv-blank" aria-hidden="true">
                  <span className="lv-pos">{zT(pos)}</span>
                </li>
              );
            })
          : v.items.map((it) => (
              <li key={it.memo} data-visual-item>
                {cell(it)}
              </li>
            ))}
      </List>
      <figcaption>{yjT(note, loc)}</figcaption>
    </figure>
  );
}
