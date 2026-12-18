# Live check: slow buttons show a spinner (design lint T28)

After any deploy that touches buttons, AI routes or `apps/web/lib/busy.tsx`:

```sh
node scripts/live-busy-check.cjs                       # default https://numerology-7v4.pages.dev
node scripts/live-busy-check.cjs http://localhost:3000 # a local build
```

What it does: opens `/yijing/meihua`, casts, clicks the AI 解卦 button, holds the AI request at the
CDP Fetch layer for 4 s and answers a stub (no AI budget spent). PASS needs the button, while pending,
to be disabled + `aria-busy="true"` + a `.spinner` in place + full colour (opacity 1) + the bottom bar,
and to settle back afterwards. Exit code 0 = pass, 1 = fail.

Browser driver: agent-board `chrome.js` (`CHROME_JS=/path/to/chrome.js` to override).
Unit coverage of the busy runner: `apps/web/test/busy.test.mjs`.
