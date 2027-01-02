# Pitfalls

Traps this repo has already hit, each checked against the code on 2026-12-28 (commit `5e20325`). Read the matching section before changing that area. When one is fixed, delete its section in the same commit.

## Dates and the answer cache

- **"This year" is the 干支 year, not `getFullYear()`.** It turns at 立春 (about 4 February). `analyzeFortune` returns it as `referenceYear` (`packages/engine/src/fortune.ts`). Still on the Gregorian year: `packages/ai/src/report.ts:207` and `packages/ai/src/context.ts:436` (河洛 facts sent to the AI), `apps/web/components/CycleCard.tsx`, `CycleCards.tsx`, `FortuneTimeline.tsx`, `apps/web/lib/basis.ts` and `ganzhi.ts`. Between 1 January and 立春 these name a different year from the rest of the reading.
- **The answer cache does not know what year it is.** `aiCacheKey` (`apps/web/lib/aiCache.ts`) has no `referenceYear`, and entries live 90 days, so a reading written before 立春 is served after it. Monthly facts have the same problem inside the 90 days.
- **Bump `PROMPT_VERSION` when the facts change, not only the prompt text.** `packages/ai/src/context.ts` feeds the report, fortune and chat routes. Commits `e185e73` and `711967b` added facts there without a bump of `fortune/v8`; `5ca615a` did the same after `report/v14`. `apps/web/test/prompt-version.test.mjs` now hashes what every cached AI route really sends and fails when it changes under the same version: bump the version first, then update its `GOLDEN` entry.

- **lunar-javascript names five solar terms in Simplified** (惊蛰, 谷雨, 小满, 芒种, 处暑) and our tables are keyed in Traditional. Normalise before any lookup: `docs/runbooks/lunar-javascript-simplified-terms.md`.

## Streams, errors and budget

- **Attach every listener before the stream starts.** `streamToPrimedResponse` (`apps/web/lib/stream.ts`) adds its second `text` listener after the first chunk, so other events in the same network chunk are lost to the reader while the cache keeps the full text. `@dawn-studio/ai-cache` 0.7.0 has the same code: fix it there too.
- **A stream that breaks half way still cost neurons.** `WorkersAITextStream.run` (`packages/ai/src/provider.ts`) calls `recordUsage` only on success, so the $2 cap undercounts.
- **Error status depends on words in the message.** `VALIDATION_RE` in `apps/web/lib/http.ts` lists mostly Simplified phrases. A new validation message it does not match, or a malformed JSON body on an AI route, returns 424 instead of 400.

## Tests and builds

- **A green test run can contain known bugs.** The web suite has 16 `todo` tests named `BUG …`, for six defects; Node does not count them as failures. List them with `rg 'todo:' apps/web/test`. The new-year one moves the clock to 2 January, when `referenceYear` has not changed yet; the real boundary is 立春.
- **Build before `npm test` on a clean checkout.** The `ai`, `engine`, `knowledge` and `pronounce` tests import `dist/`, and only the web package builds first (`pretest`).
- **`npm test` for the web package needs Node 21 or later**, because its script quotes a glob. Node 20, the Pages version, reports "Could not find". There, let the shell expand it: `cd apps/web && node --test test/*.test.mjs`.
- **`npm run typecheck` does not work**: there is no root `tsconfig.json` (TS5083). Use `npx tsc --noEmit -p <workspace>/tsconfig.json`.
- **CI runs the tests after the push, not before the deploy.** `.github/workflows/tests.yml` builds, tests and typechecks every push, but Cloudflare Pages deploys `main` without waiting for it. Push a branch first and merge when it is green.
- **Four files under `apps/web/test-dist/` are tracked** although the folder is ignored. Every web test run rewrites them; do not commit that noise.
- **The pre-push hook fails in any checkout with `node_modules`**, because `check.py` walks the disk, not the git tree. CI passes because it checks a clean clone.

## Reuse before writing

Baseline for the next audit: **48 clones, 703 duplicated lines** (jscpd, at least 70 tokens). Measure on a clean checkout: after a web test run it reads 51 / 745, because `test-dist/` is counted, and nested worktrees inflate it far more. A higher clean count is a defect.

| Need | Use | Copy that exists today |
|---|---|---|
| KV answer cache, primed stream, budget guard, `sha256hex` | `@dawn-studio/ai-cache` (already a dependency) | `apps/web/lib/aiCache.ts`, `stream.ts`, `hash.ts`, `packages/ai/src/budget.ts` |
| Fortune heading repair | `makeFortuneLineFixer` in `packages/ai/src/prompts.ts` | `apps/web/lib/fortuneRepair.ts` (about 130 lines, kept in step by hand; `apps/web/test/repair-parity.test.mjs` fails when they differ) |
| IndexedDB open and transaction helpers | one shared helper, still to be extracted | `apps/web/lib/history.ts`, `yijingHistory.ts` |
| Cached AI route skeleton | one shared handler, still to be extracted | `apps/web/app/api/report/route.ts`, `fortune/route.ts`, both yijing interpret routes |

The local cache has behaviour the shared one lacks (script lock, no sharing for a caller's own base URL) and a different key shape. Moving over must keep both, and a new key shape discards every cached answer.
