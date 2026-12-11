# 0010 · Production settings by default

Date: 2026-12-11 · Status: accepted · Issue: #8

## Context
Workers Builds deploys every merge to `main` with the default build (`npm run build`) and deploy (`npx wrangler deploy`). `wrangler.jsonc` held only development settings, so the live Worker ran with `APP_ENV=development`. That turned on the dev outbox and switched off email. The remote D1 was empty, so nothing leaked.

## Decision
- The top level of `wrangler.jsonc` is **production**: `APP_ENV=production`, `EMAIL_SENDING=on`, `EMAIL_FROM=noreply@updates.kloudmikron.com.my` (Resend's verified domain is `updates.kloudmikron.com.my`, #12) and the custom domain `training.kloudmikron.com.my`. Any build or deploy without flags ships these.
- Development settings live in `env.dev`. `vite.config.ts` sets `CLOUDFLARE_ENV=dev` for the dev server (unless already set), and the Worker test harness loads `environment: "dev"`.
- The Turnstile site key (public) is built into production bundles only. Dev and e2e builds show no widget; the local Worker has no Turnstile secret, so it skips the check.
- The dev outbox needs a local `APP_ENV` **and** a localhost request. A future config mistake can't expose codes on a public host.
- The owner approved live sign-in email and automated PR merges on 2026-12-11, so merging to `main` (which deploys) no longer waits for an owner merge. This changes the D8 rule that Bryan never merges to `main`.

## Consequences
- Workers Builds preview URLs also get production settings: real email, the production D1 and the production Turnstile key. Turnstile only allows kloudmikron.com.my hostnames, so sign-in won't work on preview URLs until a preview setup is added.
- A unit test asserts the production and dev values in `wrangler.jsonc`.
