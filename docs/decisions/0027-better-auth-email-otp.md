# 0027 · Sign-in moves to Better Auth with the email-code plugin (supersedes 0007)

- Date: 2026-12-20 · Status: accepted in code; waits for the owner's OK to apply migration 0005 in production
- Plan: `docs/AUTH-MIGRATION-PLAN.md`
- Decision: `src/worker/better-auth.ts` sets up Better Auth 1.7.31 (pinned) with the `emailOTP` plugin on D1
  through `@better-auth/kysely-adapter` (D1 dialect). `src/worker/auth.ts` keeps its routes and JSON answers
  (`/api/auth/request-code`, `/verify`, `/logout`), so the web client and e2e tests are unchanged.

## Phase 0 result: it fits, with these settings
- Runs in workerd (local dev server, all e2e and a11y tests) and in the Node test harness against local D1.
- Needs `compatibility_flags: ["nodejs_compat"]` (Better Auth uses `AsyncLocalStorage`).
- Worker bundle grows to about 840 KiB gzip (Workers limit 3 MB on the free plan).
- Better Auth writes dates as ISO text on SQLite, not integer ms. So its `createdAt`/`updatedAt` map to new
  text columns (`ba_created_at`, `updated_at`); the old integer columns `created_at` and `last_seen_at`
  are still filled (extra fields with a `Date.now()` default, and `/verify` updates `last_seen_at`).
- User ids stay as they are: `user.modelName = "users"`, new ids are `crypto.randomUUID()`.

## Every 0007 rule, and where it lives now
| Rule | Now |
|---|---|
| 6-digit code from rejection sampling | `generateOTP: randomCode()` (ours) |
| Code stored only as HMAC keyed by `AUTH_SECRET` | `storeOTP.hash` = HMAC-SHA-256 with the secret |
| 10 min expiry, 5 tries | `expiresIn: 600`, `allowedAttempts: 5`; `attemptsLeft` still returned |
| 60 s resend cool-down; 5 codes/email/h; 20 codes/IP/h; 30 verifies/IP/10 min | our `rate_limits` table and `hit()` in `auth.ts` (Better Auth's own limiter is off and its handler is not mounted) |
| Session token stored only as SHA-256 | adapter wrapper `hashSessionTokens` hashes `ba_session.token` on write and lookup |
| Cookie `__Host-session`, HttpOnly, Secure, SameSite=Lax, 30 days | `advanced.cookies.session_token`, `useSecureCookies: false` so no extra prefix, `session.expiresIn` 30 days. The value is now signed (`token.signature`) |
| Same answer for known and unknown emails | sign-up through the code is allowed, so the flow is identical |
| Turnstile fails closed in production | our `turnstileOk` check before Better Auth is called |
| Email only with `EMAIL_SENDING=on` + Resend key + sender; local `dev_outbox` | `sendVerificationOTP` calls our `sendCode`. Better Auth swallows send errors, so the callback records them and `/request-code` still answers 503 `email_unavailable` |
| CSRF: same-origin `Origin` and JSON body | unchanged middleware in `index.ts` |
| Privacy (rule 5) | IP tracking off; a session hook stores no IP address or user agent |

## Changes from the plan
- `auth.handler` is not mounted: our routes call `auth.api` directly, so no extra endpoints are exposed.
- No Better Auth `rateLimit` storage or `ba_rate_limit` table, and no `captcha` plugin: the existing
  `rate_limits` table and Turnstile check already do exactly the 0007 rules. So the later cleanup migration
  drops only `sessions` and `login_codes`, not `rate_limits`.
- Session token hashing is not built into Better Auth; the small adapter wrapper adds it. It depends on
  Better Auth looking sessions up by `token`, so the version is pinned and a test checks the stored value.

## Rollout (owner OK needed)
1. Apply `migrations/0005_better_auth.sql` to production D1 (additive: new columns and `ba_*` tables only).
2. Then merge. Code without 0005 would fail sign-in, so the order matters.
3. Old session cookies stop working; each user signs in once more with an email code. No data is lost.
4. After 30 days, a separate migration (owner OK) drops `sessions` and `login_codes`.

Rollback: revert the code PR; the old tables are untouched and the old flow works again.
