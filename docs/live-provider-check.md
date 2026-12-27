# Live check: AI provider errors, picker and Mac answers

Run after a change to the AI routes, the provider list or the yijing AI card. It drives a headless Chrome on the deployed site.

```sh
node scripts/live-provider-check.cjs badkey   # a wrong key shows the real upstream reason in the card
node scripts/live-provider-check.cjs picker   # a saved Pollinations setting falls back; the picker does not offer it
node scripts/live-provider-check.cjs mac      # qwen3:30b shows an answer, not its planning (up to 4 min)
```

Second argument: base URL. Third: a screenshot path. Exit code 0 is a pass.

- Check the custom domain (the default), not only `pages.dev`. Cloudflare replaces the body of a 502 on the custom domain and leaves it alone on `pages.dev`.
- `mac` fails with 403 on branch previews: the Access secret is set for production only.
- `badkey` uses an invalid key, so it costs nothing. The yijing answer is not requested from Workers AI in any mode.
