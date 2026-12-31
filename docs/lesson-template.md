# Lesson template: diagram first, one memory line per mark, light text

Owner rule (Hector, 2026-10-31): students read the attributes at one look, each with a plain memory line in the
manner of 《天眼風水師》; the diagram comes first; too much text on screen overwhelms.

| Part | Where | Rule |
|---|---|---|
| Opening diagram | `apps/web/app/yijing/academy/visuals.ts`, drawn by `LessonVisual.tsx` | every lesson has one, before its first section |
| Memory line (`memo`) | same entry, beside its mark | every mark has one; copied character for character from that lesson's text, never invented |
| Source | `book: true` | only when the paragraph says the line comes from the book; every other line is shown as 未校 |
| Text | `apps/web/lib/leadText.ts` | at most 120 characters show per section, the rest folds under 詳解; nothing is deleted. Diagram: at most 180 characters |

Why 120: a 360 px phone fits about 18 characters a line, so 120 is about 7 lines, under a third of a screen.
Measured in Chrome at 360 px over all 78 lessons, the densest screen shows about 240 characters of lesson text.

Forms: `grid9` compass square (south on top), `ring` cycle, `steps` order, `versus` opposites, `stack` top to bottom,
`set` parallel kinds. Pick the one that is true to the content.

## Adding a lesson

1. Add it to `lessons.ts` and `lib/yijingSite.ts`.
2. Add its entry to `visuals.ts`. A new icon goes into `visualIcons.ts` (lucide-react).
3. `npm test -w @numerology/web`. `test/lesson-visual.test.mjs` renders every lesson page and fails on: no diagram,
   diagram after the text, a mark with no memory line, a memory line that is not in the lesson, a wall of text.

## First run (2026-12-31, 78 lessons, page as it was at 7075d2f)

| Finding | Count | Outcome |
|---|---|---|
| no opening diagram with paired memory lines | 78 lessons (one, `xiantian-houtian-bagua`, already opened with its interactive chart) | fixed: 78 entries, 357 marks |
| more than 120 characters showing in a section | 379 of 380 sections, longest 594 | fixed by the fold |
| quotations shown with doubled marks 「「…」」 | seen while checking | fixed in `lib/quoteRef.tsx` |
| long previous/next buttons wider than a 320 px screen | 4 lessons | fixed |

Memory lines credited to the book in the lesson text: 56 of 357. The other 301 are the lesson's own words and are shown as 未校
until they are compared with the book, whose full text is not in this repo.
