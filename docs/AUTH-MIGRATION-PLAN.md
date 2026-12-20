# Auth migration plan: custom email passcode → Better Auth (email OTP)

Status: draft, 2026-12-20. Supersedes decision 0007 once shipped (new record 00NN-better-auth.md).
Production D1 migration in step 4 waits for the owner's OK.

## Goal
Replace `src/worker/auth.ts` (custom flow) with Better Auth + its `emailOTP` plugin on Workers + D1,
keeping every rule from 0007 and keeping every existing account and its study data.

## Current state
- Tables: `users` (id, email, display_name, created_at, last_seen_at), `sessions` (token_hash),
  `login_codes`, `rate_limits`. Seven tables reference `users(id)` (cards, attempts, excluded services…).
- Exports used by the app: `AUTH`, `SESSION_COOKIE`, `loadUser`, `requireUser`, `authRoutes`.

## Approach: keep the `users` table and its IDs (no data move)
Better Auth's user model is mapped onto the existing table (`user.modelName = "users"`, field mapping
`name → display_name`, `createdAt → created_at`), so user IDs and all foreign keys stay as they are.

1. **Phase 0 spike (local only).** Confirm on Workers + D1: Better Auth runs with the D1/Kysely adapter,
   the date format it writes matches our integer-millisecond columns (if not, add mapped new columns
   instead), and `emailOTP` + `captcha` (Turnstile) plugins work. If any blocker, stop and report.
2. **Additive migration `0005_better_auth.sql`.** `ALTER TABLE users ADD` `email_verified` (default 1 for
   existing users, who all signed in by code), `image`, `updated_at` (backfilled from `last_seen_at`).
   New tables: `ba_session`, `ba_account`, `ba_verification`, `ba_rate_limit`. Nothing dropped.
3. **Code swap.** `auth.ts` becomes a thin wrapper: `authRoutes` mounts `auth.handler`, `loadUser` /
   `requireUser` call `auth.api.getSession`. Rule mapping:
   - 6-digit code, 10 min, 5 tries → `otpLength: 6, expiresIn: 600, allowedAttempts: 5`; codes stored hashed.
   - 60 s resend cool-down and 5/email/h, 20/IP/h, 30 verifies/IP/10 min → Better Auth `rateLimit`
     custom rules (database storage), plus a small pre-check for the per-email limit if not covered.
   - Same response for known/unknown emails, Turnstile fail-closed in production, `EMAIL_SENDING`
     switch, Resend sender, local `dev_outbox` → kept in the `sendVerificationOTP` callback.
   - Cookie: `__Host-` prefix, HttpOnly, Secure, SameSite=Lax, 30 days; same-origin CSRF check kept.
   - Existing `tests/worker/auth.test.ts` rules re-pointed at the new flow; e2e login test unchanged.
4. **Deploy (owner OK needed).** Apply `0005` to production D1 with `wrangler d1 migrations apply --remote`,
   then merge. Users keep accounts, cards, attempts and settings.
5. **Sessions.** Old session cookies stop working → each user signs in once more with an email code.
   No password or data is lost. Optional: accept old `sessions` tokens for 30 days and convert them
   silently (adds code; default is NOT to do this, since sign-in is a 30-second email code).
6. **Cleanup after 30 days** (separate migration, owner OK): drop `sessions`, `login_codes`, `rate_limits`.

## Rollback
Steps 2–3 are additive: reverting the code PR restores the old flow against the untouched old tables.

## Risks
- Better Auth date/ID formats on D1 may differ from our columns (checked in Phase 0).
- Library upgrades can change behaviour; pin the version and keep the rule tests.
