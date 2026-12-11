// Seam: numerology wears the ONE shared Dawn chrome footer (lib/dawn-chrome v1).
// `node scripts/dawn-chrome.mjs check` (repo root) covers drift from the component;
// this fails if the layout stops rendering the regions or a hand-rolled footer returns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("dawn chrome: chrome/dawn-chrome.html carries the style + footer regions with the fleet band", () => {
  const html = read("chrome/dawn-chrome.html");
  for (const n of ["style", "footer"])
    assert.match(html, new RegExp(`<!--dawn-chrome:${n}-->[\\s\\S]*data-dawn-chrome="${n}"[\\s\\S]*<!--/dawn-chrome:${n}-->`));
  for (const href of ["https://dawnstudio.app/", "https://dawnstudio.app/apps", "https://dawnstudio.app/privacy"])
    assert.ok(html.includes(`href="${href}"`), `fleet link ${href} missing`);
});

test("dawn chrome: the root layout renders DawnStyle + DawnFooter; regions keep their markers; no hand-rolled footer", () => {
  const layout = read("app/layout.tsx");
  assert.match(layout, /<DawnStyle \/>/);
  assert.match(layout, /<DawnFooter \/>/);
  const dc = read("components/DawnChrome.tsx");
  assert.match(dc, /dawn-chrome\.html\?raw/);
  assert.match(dc, /region missing from/, "a missing region must fail loudly");
  assert.doesNotMatch(dc, /\{\{\s*__html:/, "dangerouslySetInnerHTML objects must be module constants");
  for (const f of ["app/layout.tsx", "app/page.tsx", "components/AppShell.tsx", "components/PageShell.tsx"])
    assert.doesNotMatch(read(f), /<footer\b/, `${f}: hand-rolled <footer>`);
});
