# 0011 · Privacy policy, terms and self-service data rights

Date: 2026-12-11 · Status: accepted (wording pending owner review) · Issue #14

## Context
Sign-in is live on `training.kloudmikron.com.my` and collects email addresses, so the app
needs a privacy policy and terms before flash cards add study data. Malaysia's PDPA 2010
gives users rights to access and correct their data and to stop processing it.

## Decision
- `/privacy` and `/terms` are SPA pages anyone can read, linked from the footer and from the
  sign-in form ("By signing in you agree to…"). A tiny History API router (`src/web/router.ts`)
  handles the few paths; no router dependency.
- The text lives in `src/web/i18n/en.json` under `legal.privacy` and `legal.terms`, so it is
  translatable and covered by the legal copy test. `raw()` reads structured (array) copy.
- Users serve themselves: `GET /api/me/export` downloads their data as JSON;
  `DELETE /api/me` deletes the account, its sessions and any pending code, and clears the
  cookie. Card states and reviews join both when flash cards ship.
- Contact address: `privacy@kloudmikron.com.my`. Operator named as "KloudMikron (Malaysia)".
- App display name: "KloudMikron Training" (renamed "KM Training Center" on 2026-12-12 at the owner's request). The operator name is always written "kloudmikron" in lowercase and shown in the monospace font (`WithBrand` in `src/web/components/Brand.tsx`).

## Consequences
- The owner must create the `privacy@` mailbox or alias and confirm the operator name and
  wording; the policy promises a reply within 21 days (PDPA).
- Every new table holding user data must be added to the export and the delete batch,
  with a test.
