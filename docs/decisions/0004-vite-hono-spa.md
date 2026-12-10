# 0004 · Vite + React SPA with a Hono API in one Worker (not Next.js)

- Date: 2026-12-10 · Status: accepted (owner ticked D2/D3 in the plan)
- Context: spec default is Next.js. The app sits behind a sign-in, so server rendering adds little.
- Decision: one Cloudflare Worker with Static Assets. `/api/*` runs the Worker first (Hono, basePath `/api`); everything else is the SPA (`not_found_handling: single-page-application`).
- Build: Vite 8 + `@cloudflare/vite-plugin` **pinned to 1.72.1**. Version 2.x no longer reads `wrangler.jsonc` and wants a new `cloudflare.config.ts`; wrangler (D1 migrations, tests, deploy) still reads `wrangler.jsonc`. Pinning keeps one config file. Revisit when wrangler reads the new format too.
- Consequences: no adapter layer; the Worker is tested directly with `app.request()`.
