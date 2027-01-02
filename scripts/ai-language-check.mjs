#!/usr/bin/env node
// 真叫一次 AI,睇日、韓報告係咪用返嗰種語言寫。用法同判讀見 docs/live-ai-language-check.md。
const [base = "https://numerology.dawnstudio.app", birth = "1990-06-15T14"] = process.argv.slice(2);
const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d)$/.exec(birth);
if (!m) { console.error("出生時間格式:YYYY-MM-DDTHH"); process.exit(2); }
const [year, month, day, hour] = m.slice(1).map(Number);
const input = { year, month, day, hour, minute: 0, gender: "男", calendar: "solar" };
const OWN = { ja: /[\u3040-\u30ff]/g, ko: /[\uac00-\ud7a3]/g };
const SECTIONS = { report: ["personality", "career"], fortune: ["overview", "dayun"] };
const jobs = Object.keys(OWN).flatMap((locale) =>
  Object.entries(SECTIONS).flatMap(([api, keys]) => keys.map((section) => ({ locale, api, section }))));

const rows = await Promise.all(jobs.map(async ({ locale, api, section }) => {
  const name = `${locale} ${api}/${section}`;
  try {
    const res = await fetch(`${base}/api/${api}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ input, locale, section, lens: "both" }),
      signal: AbortSignal.timeout(100_000),
    });
    const text = await res.text();
    if (!res.ok) return { name, ok: false, note: `HTTP ${res.status} ${text.slice(0, 120)}` };
    const lines = text.split("\n").filter((l) => l.length > 25 && !l.startsWith("#"));
    const foreign = lines.filter((l) => (l.match(OWN[locale]) ?? []).length < l.length * 0.15);
    // 干支資料行本來就全漢字,所以要過半先當失敗。
    return { name, ok: lines.length > 0 && foreign.length <= lines.length / 2, note: `${foreign.length}/${lines.length} ${foreign[0]?.slice(0, 60) ?? ""}` };
  } catch (err) {
    return { name, ok: false, note: String(err) };
  }
}));
for (const r of rows) console.log(r.ok ? "PASS" : "FAIL", r.name, r.note);
process.exit(rows.every((r) => r.ok) ? 0 : 1);
