---
name: lunar-javascript-simplified-terms
description: Fix a lookup that misses because lunar-javascript returns a solar term in Simplified and our tables are keyed in Traditional.
symptoms: castQimen or another caster throws "Cannot read properties of undefined (reading '1')" on some dates only; a solar term shows as 惊蛰 on a Traditional page; a term label stays untranslated in ja or ko
---

# lunar-javascript returns Simplified solar terms

Five of the 24 names differ from ours: 惊蛰, 谷雨, 小满, 芒种, 处暑. The other 19 are the same in both scripts, so a test on one sample date passes. In 2026 the miss hit 79 of 365 noons.

1. Find the raw names: `git grep -nE "getPrevJieQi|getNextJieQi|getJieQiTable" packages/engine/src`.
2. Turn the name into ours once, before any lookup or output. Take it by its position in the library's table, as `jieqiName` in `qimen.ts` and `ZHONG_QI` in `liuren.ts` do. Do not add a Simplified to Traditional map.
3. An unknown name must throw with the name in the message, not fall through to `undefined`.
4. Test every day of one year and assert that all 24 terms were seen (`packages/engine/test/qimen.test.mjs`).

A `Set.has` on the raw name is the quiet version of this bug: it returns false and the chart is wrong with no error.
