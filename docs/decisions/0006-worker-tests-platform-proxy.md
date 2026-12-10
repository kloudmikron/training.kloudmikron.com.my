# 0006 · Worker tests use wrangler getPlatformProxy, not vitest-pool-workers

- Date: 2026-12-10 · Status: accepted
- Context: the plan said `@cloudflare/vitest-pool-workers`. Its current release has a peer conflict with Vitest 5.
- Decision: `tests/worker/harness.ts` uses `getPlatformProxy({ persist: false })` to get a real local D1 (Miniflare), applies `migrations/*.sql`, and calls the Hono app with `app.request()`. Each test file gets a clean database.
- Trade-off: the Worker code runs in Node, not workerd, so runtime-only APIs are not exercised in unit tests. Playwright e2e runs against the real dev server (workerd) and covers that gap.
- E2E: `scripts/e2e-server.mjs` starts Vite on port 5174 with a fresh, migrated state folder (`.local/e2e-state`) every run, so rate limits never leak between runs.
