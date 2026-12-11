# Architecture

```
Browser (React SPA, Tailwind v4 + shadcn/ui, Sage + Amber tokens: docs/DESIGN.md)
   │  same origin, cookie __Host-session
   ▼
Cloudflare Worker  (wrangler.jsonc)
   ├─ Static assets: dist/client (SPA fallback)
   └─ /api/* (run_worker_first) → Hono app  src/worker/index.ts
        ├─ secure headers, no-store, Origin + JSON checks
        ├─ loadUser (session cookie → users row)
        ├─ /auth  request-code · verify · logout     src/worker/auth.ts
        ├─ /me    (requireUser)
        └─ /dev/outbox  local only
   D1 (SQLite)  migrations/*.sql
```

## Folders
| Path | What |
| --- | --- |
| `src/worker/` | Hono API: `auth.ts`, `crypto.ts`, `db.ts` (`forUser`), `ratelimit.ts`, `mail.ts`, `env.ts` |
| `src/web/` | SPA: `App.tsx`, `api.ts`, `components/ui/`, `i18n/en.json` |
| `migrations/` | D1 SQL migrations |
| `content/` | Exams, coverage, questions, cards (YAML) |
| `scripts/content/` | `content:check`, ids, near-copy (local only) |
| `tests/worker/` | API tests on a real local D1 (decision 0006) |
| `tests/e2e/`, `tests/a11y/` | Playwright + axe, desktop and mobile |

## Data rules
- Every per-user query uses `forUser(db, userId)`; it rejects SQL without `user_id = ?1`.
- Only hashes of codes and session tokens are stored. Logs carry no emails (masked in dev) or request bodies.
- Secrets (`AUTH_SECRET`, `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY`) are Worker secrets / `.dev.vars`, never in the repo.

## Environments
| `APP_ENV` | Email | Dev outbox | Turnstile |
| --- | --- | --- | --- |
| development / test | never sent; stored in `dev_outbox` | on | skipped unless secret set |
| preview | logged only | off | checked if secret set |
| production | Resend, only with `EMAIL_SENDING=on` + key + sender | off | required (fails closed) |

Decisions: `docs/decisions/`. Plan: `docs/PLAN-cloudflare.md`.
