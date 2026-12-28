# Live check: AI provider errors, picker and Mac answers

Run after a change to the AI routes, the provider list or the yijing AI card. It drives a headless Chrome on the deployed site.

```sh
node scripts/live-provider-check.cjs badkey   # a wrong key shows the real upstream reason in the card
node scripts/live-provider-check.cjs picker   # a saved Pollinations setting falls back; the picker does not offer it
node scripts/live-provider-check.cjs mac      # qwen3:30b shows an answer, not its planning (up to 4 min)
node scripts/live-provider-check.cjs models   # the model pill lists what Workers AI offers now
node scripts/live-provider-check.cjs modeladd # a model added or removed upstream (faked answer) shows without a code change
node scripts/live-provider-check.cjs modelerr # a wrong key shows the provider's own words in the picker
```

Second argument: base URL. Third: a screenshot path. Exit code 0 is a pass.

- Check the custom domain (the default), not only `pages.dev`. Cloudflare replaces the body of a 502 on the custom domain and leaves it alone on `pages.dev`.
- `mac` fails with 403 on branch previews: the Access secret is set for production only.
- `badkey` uses an invalid key, so it costs nothing. The yijing answer is not requested from Workers AI in any mode.

## Where server credentials may go

The Mac Access token and the server's env API keys go only to a provider's built-in base URL (for `custom`, the server's own `AI_BASE_URL`). A base URL from the request gets only the key from the request. `usesCallerEndpoint` in `packages/ai/src/provider.ts` decides this for the AI routes and `fetchProviderModels` in `apps/web/lib/models.ts` for `/api/models`. Tests: `packages/ai/test/server-key-scope.test.mjs`, `credentialTests` in `apps/web/test/helpers/aiRouteSuite.mjs`.

## What a caller's base URL may not touch

The answer from a base URL in the request is written by the caller's server. It never reads or writes the shared answer cache (`sharedCacheKv` in `apps/web/lib/aiCache.ts`, used by every cached route) and never adds to the shared list of retired models (`noteDeadModel` in `packages/ai/src/provider.ts`). A new cached route must take its KV from `sharedCacheKv`. Tests: `sharedStateTests` in `apps/web/test/helpers/aiRouteSuite.mjs`, `packages/ai/test/dead-models.test.mjs`.

Old deployment URLs may still run old code on the same KV, so a fix like this also moves the data it no longer trusts to a new key.

## Model lists

No model list is kept in this repo. `/api/models` asks the provider through `listModels` of `@dawn-studio/ai-cache` (Workers AI: Cloudflare's public catalog) and passes on the provider's own error text with the key cut out. The picker shows the last list it fetched only next to that error. Only a provider's default model, in `packages/ai/src/provider.ts`, is a fixed name. Tests: `apps/web/test/models.test.mjs`.
