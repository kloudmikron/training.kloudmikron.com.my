# 0007 · Small custom email-passcode flow (not Better Auth)

- Date: 2026-12-10 · Status: superseded by [0027](0027-better-auth-email-otp.md) on 2026-12-20 (plan D7 allowed either)
- Decision: about 150 lines in `src/worker/auth.ts`, following the D7 rules exactly:
  - 6-digit code (rejection sampling), stored only as an HMAC keyed by `AUTH_SECRET`; 10 min expiry, 5 tries, 60 s resend cool-down.
  - Limits: 5 codes per email per hour, 20 per IP per hour, 30 verifies per IP per 10 min.
  - Session: random 32-byte token, stored as SHA-256; cookie `__Host-session`, HttpOnly, Secure, SameSite=Lax, 30 days.
  - Same response whether or not the account exists. Turnstile is checked when a secret is set and fails closed in production.
  - Email only goes out when `EMAIL_SENDING=on` and a Resend key and sender are set. Local runs write to `dev_outbox` (served only locally) and log a masked email.
- Why: fewer dependencies and moving parts on Workers + D1, and every rule is covered by a test (`tests/worker/auth.test.ts`).
- CSRF: non-GET API calls need a same-origin `Origin` header and a JSON body.
