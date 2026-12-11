# Plan: Cloudflare-native rebuild of the legacy AWS Cert Trainer

Status: **ACCEPTED with recommended defaults, 2026-12-10.** The owner chose not to review each decision, so every `[x]` below stands. The owner will check the app once it's public. Owner-fixed points: public at launch, required sign-in with an email passcode via Resend, per-user data, one active flash-card session per user, offline sync (last update wins, server force-sync), no Practice/Browse/Study notes, dump questions ignored (D19).
Spec: `../../AGENT_INSTRUCTIONS.md`. If this plan and the spec differ, the spec wins.

## How to use this file

1. Go through **Section 3, Decisions**. Each one has an option ticked `[x]`. That is my recommendation and the default.
2. To pick a different option, move the `x`. Add anything else on the `Notes:` line.
3. Save the file and tell me "review the plan". I'll check that your choices fit together and that hard rules still hold. Then I'll turn them into `docs/decisions/NNNN-*.md` and start Phase 0.

---

## 1. What "rebuild the legacy" means here

The legacy app (`aws-cert-trainer/`) is a no-build HTML/JS app served by `scripts/serve.js` over Tailscale. It has these features:

| Legacy feature | In the rebuild |
|---|---|
| Mock exam: timed, palette, flagging, pass/fail, per-topic breakdown, missed list | **Full exam** + **Domain drill**. The server holds the timer, the questions follow the official domain weights, and the results page follows spec §4. |
| Flashcards: flip, Got it / Still learning, hide mastered | **Flash cards** with FSRS: Again / Hard / Good / Easy, daily due queue, decks by exam, domain and service. |
| Server-side history in `store.json`, synced across devices (one shared store for everyone) | **Per-user accounts.** Sign-in is required, and every history, review, note and report row belongs to one user in D1. |
| One shared active session (`/api/session`) | **One active flash-card session per user**, saved on the server. Starting a new one replaces it after asking. It resumes on any device the user signs in on. Exam attempts also belong to the user and use a server-side `endsAt`. |
| Update banner (`/api/version`) | Same idea: a version endpoint plus a service-worker update prompt. |
| PWA / offline (`sw.js`, manifest) | Kept for flash cards. Full exams need a connection. |
| Read-through, study notes | **Dropped (owner decision 2026-12-10).** No practice / browse mode and no study notes. |
| Full bank / unique bank switch | **Dropped.** It isn't needed because the new content is de-duplicated by `content:check`. |
| Topic keyword tagging | Replaced by real exam-guide domains and task statements. |

**Not carried over: the dump-derived legacy questions and their explanations** (see D19 for the 50 non-dump `focus-*` items and the coverage map). That content comes from ExamTopics-style dumps, which hard rule 1 and spec §11 forbid. It stays local and private. The new GitHub repo never contains `aws-cert-trainer/` or anything copied from it. All content is new, written from AWS docs and exam guides, and goes through the spec §7.4 pipeline. The dump items aren't an open decision.

---

## 2. Target architecture (with recommended choices)

```
GitHub repo (private) ── push ──► Cloudflare Workers Builds
                                   ├─ PR / branch  → preview URL (auto)
                                   └─ main         → production (owner-approved merge)

One Cloudflare Worker
 ├─ Static assets: Vite + React SPA, styled with Tailwind CSS + shadcn/ui (UI, PWA, i18n files)
 ├─ /api/*  Hono router, Zod validation
 │    ├─ exams, attempts (server timer, answers held until submit)
 │    ├─ cards/reviews (FSRS), reports
 │    └─ auth middleware (every /api route except health needs a user), export/import/delete
 ├─ D1 (SQLite) via Drizzle: users, attempts, answers, card_states, card_sessions, reviews, reports, published content
 ├─ Rate Limiting binding on auth + API
 └─ Cron Trigger: content freshness job (spec §7.4 step 5)

Content: /content/**/*.yaml in the repo → npm run content:check → build step seeds D1
```

### Per-user data model (sketch)

Every user table has `user_id` as its first key column. Every query goes through one helper that adds `WHERE user_id = ?` from the signed-in user, so one user can never read another's rows. Tests check this for every route.

| Table | Key | Notes |
|---|---|---|
| `users` | `id` | Email, display name, created / last seen. Nothing else (privacy rule 5). |
| `attempts` | `id`, `user_id` | Mode, exam, `startedAt`, `endsAt`, status. A user may have one unfinished full exam per exam (see D17). |
| `attempt_answers` | `attempt_id`, `question_id` | Autosaved. Scored only on submit. |
| `card_states` | `user_id`, `card_id` | FSRS state per card (due, stability, difficulty, reps, suspended). |
| `card_sessions` | `user_id` (**unique**) | The single active flash-card session: queue, position, deck filter, `updatedAt`. Unique index enforces one per user. |
| `reviews` | `user_id`, `card_id`, `reviewedAt` | Review log, used for retention stats and FSRS tuning. |
| `reports` | `id`, `user_id` | Report-a-problem queue. The reviewer sees the item and the text, not the user's email. |

Two devices on the same flash-card session: the last write wins, using `updatedAt`. The other device sees a "continued on another device" notice and reloads the session.

Folders follow spec §8: `/src` (`/src/web`, `/src/worker`), `/content/exams`, `/content/questions/<exam>/`, `/content/cards/<exam>/`, `/scripts`, `/tests`, `/docs`.

Some checks change on Cloudflare:
- `test` runs Vitest with `@cloudflare/vitest-pool-workers`, so Worker code is tested in the real runtime.
- `test:e2e` and `test:a11y` run Playwright + axe against `wrangler dev` locally and against the preview URL in CI.
- Everything else matches spec §8.1.

---

## 3. Decisions (tick one per item)

### D1. First exam
- [x] **SAA-C03 (Solutions Architect – Associate).** The legacy app's SAA focus content suggests this is the exam you're studying for.
- [ ] CLF-C02 (Cloud Practitioner). It's easier to reach 200 accurate questions and 300 cards, so launch comes sooner.
- [ ] Other: ___

Either way, I'll check the current official exam guide first and record its version and date. AWS may have released a newer version.
Notes:

### D2. Frontend / app framework
- [x] **Vite + React SPA + Hono API in one Worker.** This is the most Cloudflare-native setup, with no adapter layer, and it's simple to test. It needs a decision note because the spec default is Next.js.
- [ ] Next.js (App Router) on Workers via the OpenNext adapter. This is the spec default, but it adds an adapter, has Node-compat edge cases and makes builds heavier.
- [ ] React Router v7 (framework mode) on Workers. It adds server-side rendering, which an app that mostly sits behind a login rarely needs.
- [ ] Astro + React islands. Good for content pages, weaker for an interactive exam app.

Notes:

### D2a. UI styling — **decided by owner 2026-12-10: shadcn/ui**
- **shadcn/ui on Tailwind CSS v4**, with Radix primitives underneath. Components are copied into `src/web/components/ui/` and owned in the repo, not pulled in as a runtime dependency, so they can be edited freely.
- Why it fits: Radix gives keyboard and screen-reader behaviour for dialogs, menus, radio groups and toasts, which helps meet WCAG 2.2 AA. It's Tailwind, the spec's default. It works with Vite (no Next.js needed).
- Components planned: Button, Card, RadioGroup and Checkbox (answer options), Dialog and AlertDialog (submit confirm), Progress (timer and exam progress), Badge (flagged, answered), Tabs, Sheet (mobile question navigator), Sonner toasts (sync status, new version), Form + Input (email and passcode via `input-otp`), Tooltip, Skeleton.
- Theming: shadcn CSS variables with a light and dark theme following the system setting. No AWS colours, logos or branding (hard rule 2). Every colour pair is checked for 4.5:1 contrast. State is never shown by colour alone: answered, flagged and correct/wrong also get an icon and text.
- Rules: all UI text goes through the translation files, not hardcoded in components. The card flip and all transitions respect `prefers-reduced-motion`. Axe runs on every screen in CI.

Notes:

### D3. Cloudflare hosting product
- [x] **Workers with Static Assets.** This is where Cloudflare is putting its new features, and you get one deploy unit for the UI and the API.
- [ ] Pages + Pages Functions. It still works, but new features land in Workers first.

Notes:

### D4. Database
- [x] **D1 (SQLite) + Drizzle.** It's native and has a free tier. The spec allows SQLite for the MVP.
- [ ] External Postgres (e.g. Neon) via Hyperdrive. This matches the spec default, but it's a second vendor and a second bill.
- [ ] D1 for the MVP, moving to Postgres later. I'd write the schema so it can be ported.

Notes:

### D5. Exam attempt state (server timer, answer security)
- [x] **D1 rows.** Each attempt stores `endsAt`, the server rejects late answers, and a submit or auto-submit after `endsAt` is enforced on every request and by a cron sweep.
- [ ] One Durable Object per attempt. It gives strongly consistent per-attempt state and an exact alarm for auto-submit, but it's more moving parts.

Notes:

### D6. Who can use it — **decided by owner 2026-12-10: public from launch**
Anyone can sign up with their email. What that adds:
- **Privacy policy and terms pages.** I'll draft them, but the wording is yours to approve (legal). Malaysia's PDPA applies to you as the operator, so the policy covers what's stored (email, study progress), why, how long it's kept, and how to delete it.
- **Abuse protection on the passcode form:** Cloudflare Turnstile (free, privacy-friendly, no cookies for tracking), plus per-email and per-IP rate limits, plus disposable-email blocking (see below).
- **Launch gate (spec §7.4):** at least 200 published questions and 300 cards before the public link is shared.

Disposable / throwaway email addresses:
- [x] **Allow them.** Turnstile and rate limits are enough at this size.
- [ ] Block known disposable domains (uses a maintained list in the repo).

Notes:

### D7. How users sign in (sign-in is required, no passwords, email passcode)
Your choice: **no passwords. Sign in with a one-time passcode sent by email.** This changes spec §6, which says the app "works without an account". I'll write a decision note for that.

How the passcode login is provided (**owner chose Resend, 2026-12-10**):
- [x] **App-owned email passcode from day one, with codes sent through Resend.** It's built with Better Auth's email-OTP plugin on Workers + D1, or a small custom flow if that plugin doesn't fit the Workers runtime; I'll check at Phase 0. Cloudflare Access isn't used for login.
- [ ] Cloudflare Access One-time PIN (Cloudflare sends the code, no Resend). It only fits a private app.

Passcode rules:
- [x] **6 digits, valid for 10 minutes, 5 tries per code, a resend cool-down of 60 seconds, rate-limited per email and IP. The code is stored only as a hash. Sessions use HttpOnly Secure cookies and last 30 days.**
- [ ] Other: ___

Resend setup (needs you):
- A Resend account. The API key is stored as a Worker secret (`RESEND_API_KEY`) and never committed.
- A **sender domain you own**, verified in Resend through DNS records (SPF/DKIM), e.g. `login@mail.<your-domain>`. Resend's test sender only delivers to your own Resend account email, so a real domain is needed before anyone else can sign in. This affects D10.
- Free-tier limits as of my knowledge (mid-2026): about 3,000 emails a month and 100 a day. I'll re-check them at setup. With 30-day sessions, most users only need a code about once a month, so the free tier covers roughly a few hundred active users. Past that:
  - [x] **Start on the Resend free tier. I warn you at 70% of the daily or monthly limit, then ask before upgrading** (paid plan about USD 20 a month, roughly RM 88, to re-check).
  - [ ] Start on the paid plan now.
- Email sending is ask-first (rule 6). Local and preview environments write the code to the dev console and never send. I'll ask you before turning on real sending in production.

Who may sign in: **anyone** (D6 is public). Each request for a code needs a Turnstile check, and the response is the same "check your email" screen whether or not the account exists.

Notes:

### D16. Guest mode
- [x] **No guest mode.** You must sign in before you can do anything. All data is server-side and per user, which is simplest and matches what you asked for.
- [ ] Let people try a sample quiz signed out, saving nothing, then require sign-in for exams, cards and history.
- [ ] Full guest mode on the device (IndexedDB), merged into the account on first sign-in. This is the original spec §6, but it's the most work.

Notes:

### D17. Limits on active sessions
Flash cards: **one active session per user** (your requirement, not optional).
Exam attempts:
- [x] **One unfinished attempt per exam per user.** Starting a new one asks you to resume the old one or abandon it.
- [ ] One unfinished attempt of any kind per user.
- [ ] No limit.

Offline flash cards: covered by D18 (offline sync is required).

Notes:

### D18. Offline sync (required: last update time wins, server can force-sync the client)
How it works (applies to every option below):
- The client keeps a local copy in IndexedDB plus an **outbox** of changes made offline. Each change has `updatedAt` and a per-device `deviceId`.
- When the client comes online (and on app open, sign-in, every 5 minutes, and a new app version), it first **pushes** its outbox. The server applies each change only if its `updatedAt` is newer than the stored row. The server then sends back the authoritative state, and the client **replaces** its local copy with it. That's the force sync: the server always has the last word.
- Server-triggered force sync: each user has a `syncEpoch`. If the server bumps it (data repair, account reset, content retired), the client drops its local copy, keeping only unsent outbox items, and re-pulls. An admin script bumps it, or the server does automatically.
- Clock skew: the client measures its offset from server time on each sync and corrects `updatedAt` with it, so a wrong phone clock can't "win" forever. The server also rejects timestamps in the future.
- Deletes are tombstones (`deletedAt`), so a delete made offline isn't undone by another device.
- Full exams stay online-only, because the server timer and answer security (spec §8) can't work offline. Flash cards work offline.

What "latest update time wins" applies to:
- [x] **Last-write-wins per record for state** (card session position, card suspend, settings). **Review ratings are an append-only log** and are never overwritten. The server merges all ratings by time and recalculates FSRS card state. This way no rating made offline on one device is lost to another device's newer write.
- [ ] Last-write-wins for everything, including card FSRS state. Simpler, but a rating made offline can be silently lost if another device wrote later.
- [ ] Last-write-wins on the whole user snapshot. Simplest, but any offline change on device A is lost if device B synced after it.

Offline limit:
- [x] **The outbox keeps up to 30 days / 5,000 changes.** Past that, the user is told to go online. If the sign-in has expired, the outbox waits until they sign in again and is never thrown away.
- [ ] Other: ___

Notes:

### D19. What can come over from the legacy SAA focus set
The legacy `data/saa-focus.json` has **1,029 questions**:
- **979 `saa-*` items** come from the ExamTopics-style SAA-C03 dump. They are real exam questions, even though they're filtered to in-scope topics. **They cannot be carried over** (hard rule 1, spec §11, AWS Certification Agreement and copyright). On a public app they would also put you at legal risk and get the site taken down. That isn't an option.
- **50 `focus-*` items** were written separately to fill coverage gaps (`explanations/focus/new-questions.json`). They aren't from the dump. But they have no sources, no why-wrong text and no review, and they don't match the new schema.

What we can use:
- [x] **The SAA-C03 coverage map.** That's the in-scope / out-of-scope service list and the gap list in `explanations/focus/gaps.md`, taken from the official exam guide. It's only used to decide *which topics* the new original questions cover. No question text is used.
- [x] **The 50 `focus-*` items as `draft` candidates.** Each one is first checked locally against the 979 dump stems for near-copies (anything similar is thrown away). It then gets rewritten into the new schema with sources and why-wrong, and goes through the full verify step before publishing.
- [ ] Don't use the 50 `focus-*` items. Write everything fresh.

Notes:

### D20. Content depth and launch target
- [x] **Full coverage before launch: about 500 questions and 400 cards for SAA-C03.** Every knowledge/skill bullet in the current exam guide gets at least 2 questions (target 3) at mixed difficulty. `content:check` fails on any bullet under its minimum, any domain off its weight, or near-duplicates. This raises the spec's minimum of 200/300.
- [ ] Launch at 200/300 and grow to 500/400 after.

Difficulty and design calibration:
- [x] **Calibrate against AWS's official sample questions and the exam guide.** These cover the style, keyword use (MOST cost-effective, LEAST operational overhead), multi-answer share and scenario length. Also allowed: aggregate format numbers computed by a local script over the legacy bank (average stem length, multi-answer share, difficulty mix), with no question text read or reused.
- [x] **Near-copy check against the legacy bank runs locally on every batch.** Anything too similar to a dump item is rewritten or thrown out. Its output is a similarity score only.

Notes:
- 2026-12-10 (Bryan): Coverage map built from SAA-C03 guide v1.1 (2026-10-29): 189 bullets, per-bullet minimums total 459 questions. Per-bullet minimums and domain weights cannot both hold across the whole bank. Decision: domain weights 30/26/24/20 are applied when each mock exam is assembled; `content:check` enforces per-bullet minimums on the bank plus a d1 (Secure) top-up of about 54 questions so d1 has enough depth for its 30% share. Bank target ≈ 513 questions, 410 cards (407 after the 2026-12-10 service-status check: Proton 0, Snow Family 1).
- 2026-12-10 (owner, decision 0003): **Superseded.** Questions and cards match per topic, capped at 3 per topic (later 5). Targets are 459 questions and 459 cards; the d1 top-up is dropped. Launch needs every topic at its target, with equal published questions and cards.

### D8. Deploy pipeline
- [x] **Workers Builds (Cloudflare's GitHub integration) + GitHub Actions for checks.** Every PR gets a Cloudflare preview URL, and CI runs lint, typecheck, test, content:check, e2e and a11y. **Merging to `main` deploys to production.** Your merge counts as the production approval rule 6 requires, and I never merge to `main` myself.
- [ ] GitHub Actions does everything (checks + `wrangler deploy`). You'd store a Cloudflare API token as a GitHub secret.
- [ ] Workers Builds for previews only. Production is a manual "promote" in the Cloudflare dashboard.

Notes:
- 2026-12-11 (owner): Owner approved automated issues, branches and PR merges, so Bryan's merges to `main` deploy to production. Production settings are the default in `wrangler.jsonc` (decision 0010).

### D9. GitHub repo
Visibility:
- [x] **Private.** Your original question bank and answers stay private.
- [ ] Public. The code and content are open to anyone, so answers can be read from the repo.

Owner account: ___ (needed). Repo name:
- [x] **`training-kloudmikron-com-my`** (Worker, D1 database and package name; renamed from `cert-practice` on 2026-12-11)
- [ ] Other: ___

Notes:

### D10. Domain
A public app needs a real address, and Resend needs a sender domain you own (D7).
- [x] **One domain you own, with its DNS managed on Cloudflare.** The app runs at e.g. `study.<your-domain>` and email is sent from `mail.<your-domain>`. Domain: ___
- [ ] App stays on `*.workers.dev`, email from a domain you own. That's free, but it looks less trustworthy to users and to spam filters.
- [ ] Buy a new domain for this. That costs money (about USD 10–15 a year for a `.com` through Cloudflare Registrar, re-checked before buying), so I'll ask you first. A name is branding, so you choose it.

Notes:

### D11. Spaced repetition algorithm
- [x] **FSRS** via the `ts-fsrs` library. It schedules better than SM-2 and the library is well maintained.
- [ ] SM-2. Simpler, but worse scheduling.

Notes:

### D12. Content authoring and storage
- [x] **YAML files in the repo.** `content:check` runs in CI, and the build seeds only `published` items into D1. Every change is reviewed in a PR.
- [ ] Edit content in an admin UI and store it in D1. Faster to edit, but there's no PR review or history unless I build it.

Notes:

### D13. Analytics and error tracking
- [x] **Cloudflare Web Analytics (cookieless, no consent banner needed) + Workers Logs / Observability.** Both stay inside Cloudflare.
- [ ] Add Sentry for errors. That's a third party, so it'd need disclosure and scrubbing of personal data.
- [ ] No analytics at all.

Notes:

### D14. Plan and budget
- [x] **Workers Free plan to start.** I'd move to Workers Paid only if we hit the limits.
- [ ] Start on Workers Paid now (about USD 5 a month, roughly RM 22). It gives higher limits and more cron and CPU headroom.

Prices and limits are from my knowledge as of mid-2026. I'll re-check them on Cloudflare's pricing page before setup, and I won't spend anything without asking.
Notes:

### D15. Legacy features to include in the MVP (tick all you want)
- [x] Full exam + results
- [x] Domain drill
- [x] Flash cards (FSRS)
- [x] Cross-device resume (per user): exam attempts + the active flash-card session
- [x] Offline PWA for flash cards
- [x] "New version available" banner
- [ ] Quick quiz (10 questions). This one is new and wasn't in the legacy app.
- [ ] Malay UI at launch. The strings will be in translation files either way.

Notes:

---

## 4. Phases (after decisions are confirmed)

Each phase ends with the spec report (Done / Verified / Not done / Needs you / Risks) and a PR you review.

| Phase | Deliverable | Exit check |
|---|---|---|
| **0. Scaffold + auth** | Repo, `wrangler.jsonc`, Worker + SPA with Tailwind v4 + shadcn/ui initialised (theme, base components), hello page with the disclaimer footer, D1 binding, Drizzle migrations incl. `users`, auth middleware per D7, user-scoped query helper, CI workflow, PRD / ARCHITECTURE / CONTENT_GUIDE / BACKLOG, decision notes for D2–D17 | Preview URL needs a sign-in and shows the signed-in user; isolation unit tests pass; all 6 check scripts green |
| **1. Content system** | Exam config (guide checked), Zod schemas, `content:check` (schema, answer count, unique IDs, near-duplicates, link 200s, domain balance), 50 original seed questions as `draft`, verification pass, `CONTENT_LOG.md` | `content:check` passes; seeds verified and marked `reviewed` |
| **2. Full exam + results** | Server timer, autosave, resume, flag, navigator, review screen, auto-submit, weighted selection, estimated score, results and review (explanations, why-wrong, source links, report button) | Manual full timed attempt with a mid-exam refresh and a timeout auto-submit |
| **3. Flash cards** | Decks, FSRS, daily queue, keys / swipe, reduced motion, "add missed questions to cards" | e2e + unit tests for scheduling |
| **4. Offline sync** | IndexedDB store, outbox, push-then-pull sync, `syncEpoch` force sync, clock-offset correction, tombstones, review-log merge | e2e: two devices offline, conflicting edits, reconnect, both end up identical to the server; forced resync wipes and restores the client |
| **5. Dashboard + account controls** | Dashboard, export / import / delete my data, rate limits | e2e: two users can't see each other's data; one user resumes the same card session on a second device |
| **6. Content to launch** | ~500 published questions, ~400 cards (D20) | `content:check` domain balance |
| **6b. Public launch** | Privacy policy + terms (owner-approved), Turnstile, custom domain, Resend live sending (owner go-ahead), production deploy (owner merge) | Launch gate met; sign-in tested from Gmail and Outlook; axe + Lighthouse on production |
| **7. Polish** | Lighthouse ≥ 90, CSP and security headers, i18n check, freshness cron | Lighthouse + axe reports |

---

## 5. Needs you (only you can give these)

- A GitHub account to own the repo (D9), and connecting it to Cloudflare (a one-time sign-in).
- A Cloudflare account. Its account ID goes in config, and API tokens stay as secrets (never in the repo).
- A Resend account (you add the API key as a secret yourself, or through a secure prompt; never in chat or the repo).
- A domain for the email sender, with access to its DNS (D10).
- Your go-ahead before real emails are sent in production.
- Approval of the privacy policy and terms wording (I draft, you approve). An app name and branding, if you want something other than a placeholder.
- A domain, if not using `workers.dev` (D10).
- Production approval, given by merging to `main` (D8).

## 6. Risks

- **Public signup abuse** (code-request spam that burns the Resend quota, bots). Mitigated with Turnstile, rate limits, alerts at 70% quota, and no email sent for repeated requests within the cool-down.

- **Offline sync bugs** are the hardest part to get right. They're kept small by: server as the only source of truth, one sync path (push then pull), append-only reviews, and a conflict test suite run in CI.

- **Data leaking between users.** One user-scoped query helper is the only way to reach user tables. Every route gets a two-user isolation test, and I review it before each merge.
- **Login email deliverability.** Codes can land in spam if SPF/DKIM aren't set up. I'll verify the domain in Resend and test with Gmail and Outlook before launch. If Resend is down, sign-in fails, but existing 30-day sessions keep working.

- **Legacy leak.** Copying anything from `aws-cert-trainer/` into the repo would break hard rule 1. To prevent it, the new repo is a separate folder with its own git history, `.gitignore` blocks `aws-cert-trainer/`, and `content:check` can compare new stems against the legacy bank *locally only* to flag accidental near-copies. The legacy data is never committed.
- **Exam guide drift.** SAA-C03 / CLF-C02 may have new versions by now, so I'll check before writing content.
- **Cloudflare limits and pricing change.** I'll re-verify them at setup. D1's per-query limits and Worker CPU time affect how exams are selected, so selection is done with small indexed queries.
- **Content volume.** 200 verified questions is the slowest part. Accuracy comes before speed (rule 4).
- **Spec deviations** need decision notes: D2 and D4 if accepted, D16 (sign-in required, against spec §6), and **no Practice mode** (spec §4.1 and build-order step 2; owner removed it 2026-12-10). Without Practice mode, the only place to see explanations is the exam results review and flash cards, so "Report a problem" goes there. They're listed in Phase 0.
