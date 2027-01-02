// 小標題修復有兩份手抄:服務端 packages/ai fixFortuneHeadings、客戶端 lib/fortuneRepair。
// 改一份漏一份 → 直播與歷史顯示不同數字。這裡用真運勢數據逐行對比。
import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeFortune } from "@numerology/engine";
import { fixFortuneHeadings } from "@numerology/ai";
import { repairFortuneMarkdown } from "../test-dist/fortuneRepair.js";

const NOW = new Date("2026-06-01T00:00:00Z");
const fortunes = [
  { year: 1990, month: 6, day: 15, hour: 14, gender: "男" },
  { year: 1958, month: 2, day: 4, hour: 0, gender: "女" },
].map((b) => analyzeFortune(b, { now: NOW, yearsBack: 5, yearsAhead: 8 }));

/** 弱模型實際出現過的走樣形狀 + 正文。 */
function drifted(f, i) {
  const d = f.bazi.daYun[i % f.bazi.daYun.length], y = f.bazi.liuNian[i % f.bazi.liuNian.length];
  return [
    `### ${d.ganZhi}運（–歲／–年）`, `- 歲（-）：${d.ganZhi}運`, `**${d.ganZhi}运（- 岁/-）**`, `### ${d.ganZhi} Luck Period (ages –)`,
    `### ${d.ganZhi} 대운（–세／–년）`, `### ${d.ganZhi}運（${d.startAge}–${d.endAge}歳／–年）`, `### ${y.year}년（–, –세）`, `### ${y.year}年（甲子、99歳）`,
    `### ${d.ganZhi}運（${d.startAge}–${d.endAge}歲／${d.startYear}–${d.endYear}年）`,
    `### ${y.year}年（–，–歲）`, `### ${y.year}年（甲子，99歲）`, `年（${y.ganZhi}年）`, `流年（${y.ganZhi}年）：承先啟後的一年`, `年${y.ganZhi}之氣漸盛,宜守不宜攻,凡事三思而後行,切忌急進求成。`, `### ${y.year} (${y.ganZhi}, age –)`,
    "紫微大限：無。分析：平穩。", "紫微大限:甲子,留意財帛。", "紫微大限：无",
    `這步${d.ganZhi}運整體不錯,${y.year}年尤佳。`, `回顧${y.year}年,事業剛起步。`, "## 三、近年回看", "", "正文沒有數字。",
  ];
}

for (const locale of ["zht", "zhs", "en", "ja", "ko"]) {
  test(`修復 parity(${locale}):單行與多行狀態下,客戶端 = 服務端`, () => {
    let changed = 0;
    for (const f of fortunes) {
      for (let i = 0; i < 14; i++) {
        const lines = drifted(f, i);
        // 兩行一組,中間隔正文:客戶端另有「相鄰重複標題」去重,不屬 parity 範圍。
        for (const a of lines) {
          for (const b of lines) {
            const md = `${a}\n隔開。\n${b}\n紫微大限：無`;
            const server = fixFortuneHeadings(md, f, locale);
            assert.equal(repairFortuneMarkdown(md, f, locale), server, JSON.stringify(md));
            if (server !== md) changed++;
          }
        }
      }
    }
    assert.ok(changed > 1000, `樣本太少觸發修復:${changed}`);
  });
}

test("修復冪等:服務端修好的文本,客戶端再修一次不變", () => {
  for (const f of fortunes) {
    const once = fixFortuneHeadings(drifted(f, 3).join("\n隔開。\n"), f, "zht");
    assert.equal(repairFortuneMarkdown(once, f, "zht"), once);
  }
});
