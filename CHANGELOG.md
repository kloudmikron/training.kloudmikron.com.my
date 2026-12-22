# Changelog

## Unreleased

### 2026-12-23 · Bot standing instructions in `agents/`
- Added `agents/` with the standing instructions of the three km-training-center bots (Bryan, Quill, Verity), with personal details and local paths removed.

### 2026-12-20 · Sign-in runs on Better Auth (decision 0027, supersedes 0007)
- Email-code sign-in now uses Better Auth with its email-code plugin. Screens, codes, limits and cookie rules stay the same.
- New additive migration `0005_better_auth.sql` (new user columns and `ba_session`, `ba_account`, `ba_verification` tables). Not yet applied in production.
- After release, everyone signs in once more with an email code; accounts, cards, exams and settings are kept.
- Data export lists sessions from the new table; deleting an account also removes its Better Auth sessions and pending code.

### 2026-12-19 · Choose services to study (decision 0025)
- Account › Flash cards › Services to study: every service is ticked by default. Untick a service to leave its cards out of study.
- Flash cards no longer has the "Study one topic" and "Study one service" dropdowns; Start studying covers every ticked service.

### 2026-12-19 · Topic cap raised to 5 (decision 0024)
- Each exam-guide topic can now hold up to 5 questions and 5 cards (was 3). Targets are unchanged until new content is written.

### 2026-12-19 · Content batch N: coverage gaps closed, Snowball removed (#68, decision 0023)
- 13 new SAA-C03 questions and 14 new flash cards; every exam-guide topic now has as many published cards as questions (472 each).
- Snowball Edge is no longer offered as a wrong option in any question (AWS stops supporting Snowball devices on 31 Dec 2026).
- One surplus Aurora Auto Scaling card retired so its topic matches its question count.
- Content check no longer asks for content on services AWS no longer recommends (Proton, Data Pipeline, Snow Family, VMware Cloud on AWS, Application Discovery Service).

### 2026-12-19 · Separate topic and service dropdowns; card settings on Account (#58)
- Flash cards: "Study one topic" and "Study one service" are now two separate dropdowns.
- New cards per day and Reset progress moved from Flash cards › Settings to a Flash cards section on the Account screen.

### 2026-12-19 · Reset flash card progress (decision 0022)
- Flash cards › Settings has a Reset progress button. After you confirm, your card ratings, review history, streak and current session are deleted and every card is new again. Settings and exam results are kept.

### 2026-12-13 · Simpler study screen
- "Tap to flip" is on the card; Not yet and Got it are always visible below it.
- The study header is a back arrow; the deck title is gone.

### 2026-12-12 · Flip the card both ways
- The card shows only the question or only the answer. Tap it (or press Space) to flip back and forth.

### 2026-12-12 · Tap to reveal (decision 0021)
- Tap the flash card to see the answer; the Show answer button is gone.
- Question and answer are the same text size; long cards scroll inside the card.
- The Skip button is removed. Cards skipped before can still be brought back from the deck list.

### 2026-12-12 · Theme switch in Account
- The theme switch moved from the footer to Account settings and is now three icons: Match device, Light and Dark. Before signing in, the app follows the device theme.

### 2026-12-12 · Quieter footer
- The footer is now one short line, "Independent study tool, not affiliated with AWS.", with About, Privacy policy and Terms of use links.
- New About page with the full disclaimer, the no-guarantee notice and the original-content note. The exam start screen still shows the full disclaimer.

### 2026-12-12 · Scenario-first flash cards (decisions 0018, 0019)
- 270 flash cards rewritten as client scenarios: the front describes a situation and asks what to build; the back gives the best fit and why, then other workable ways, simplest first, each with an AWS source.
- The deck has 273 cards, including card 0154 after its follow-up review on 2026-12-13.

### 2026-12-12 · Installable app (decision 0020)
- KM Training Center can be added to the home screen and opens in its own window. Account has an "Install app" button on Android and desktop Chrome, Edge and Brave, and the Add to Home Screen steps on iPhone and iPad.
- New app icon: a "KM" monogram on sage. The phone's status bar matches the chosen theme, and the layout clears the notch and home bar.
- No offline use yet: that comes with sync.
- Removed the out-of-date "Practice exams are coming" line from Account.

### 2026-12-12 · Shorter Today labels
- Flash card home: the Today counters now read Due · New · Done, so the three numbers line up on phones.

### 2026-12-12 · Scenario-first cards (decision 0019)
- Content guide: cards now start from a client's situation and ask for the fitting solution; no number-recall cards. The existing deck is being rewritten in verified batches.

### 2026-12-12 · Scenario alternatives and spelled-out acronyms (decision 0018)
- Scenario flash cards can list other ways to meet the need, simplest first, each with a trade-off and source. The first one: scheduled endpoint checks now also shows Route 53 health checks and EventBridge + Lambda.
- The RPO/RTO card now reads "Recovery Point Objective (RPO)" and "Recovery Time Objective (RTO)".
- content:check flags scenario cards without alternatives.

### 2026-12-12 · Study screen fits one screen (decision 0017)
- On phones the flash-card screen is now exactly one screen: no scrolling. Card text shrinks to fit, never below 14 px for the question.
- The footer is hidden while studying; it stays on every other screen.
- Fixed on phones: topic rows and the service picker on the flash-card home, and the drill pickers on Exams, no longer wrap unevenly or run past the edge.

### 2026-12-12 · Renamed to KM Training Center
- The app is now called "KM Training Center" (page titles, header, privacy policy, terms). The operator name is written "kloudmikron": always lowercase, and set in the monospace font wherever the app shows it (privacy policy, terms). Email addresses are unchanged.
- Sign-in emails come from "KM Training Center"; the data export file is `km-training-center-data.json`.

### 2026-12-12 · Focused screens and three-button flash cards (decision 0016)
- Flash cards: after the answer, just **Not yet**, **Got it** and **Skip, I know this** (keys 1, 2, 3). Hard, Easy and the "next in" times are gone.
- Flash-card home: one **Start studying** button with today's numbers; topics and settings fold away.
- Exams: rules fold under "How it works"; the question screen keeps only Previous and Next, with Review in the question list.
- Phones: bottom tab bar with icons, bigger buttons and answer tiles, actions fixed within thumb reach. The menu hides during a study session or exam.

### 2026-12-12 · Design system: Sage + Amber (decision 0015)
- New look: ivory and sage with amber for flagged questions, Inter font (self-hosted), pill buttons and soft cards. See `docs/DESIGN.md`.
- Dark mode follows the device, with a Theme switch in the footer (Match device / Light / Dark). The choice stays on the device.
- Every colour pair is checked for WCAG 2.2 AA contrast in both themes (`tests/contrast.test.ts`); axe runs in both themes and with a forced theme.

### 2026-12-12 · Content batch G
- 40 questions and 40 flash cards on new angles for topics that had one item, weighted to Design High-Performing Architectures (#32); first items on Amazon FSx, Amazon Polly, AWS RAM and Availability Zones.
- Bank: 273 published questions and 273 published cards.

### 2026-12-12 · Content batch F
- 40 questions and 40 flash cards across all four SAA-C03 domains (#29).
- Bank: 233 published questions and 233 published cards.

### 2026-12-11 · Exam screens (beta)
- New **Exams** page in the main menu, labelled Beta while the bank grows (#28): start a full SAA-C03 mock exam or a domain drill, continue an attempt in progress, and open past results. Starting a second attempt of the same kind asks before ending the first.
- Question screen: one question at a time, radio buttons or checkboxes (stops at the number to choose), flag for review, a question navigator that states each question's state in text, Previous / Next, and a countdown against server time with spoken warnings at 10, 5 and 1 minutes. Answers save as you go, in order, with a retry if a save fails. When time runs out the exam submits itself.
- Review screen with unanswered and flagged questions, then a confirm step before submit.
- Results: raw score, Estimated scaled score and Estimated passing mark, above or below (mock exams only, with a note that it is not a prediction), time taken, score by domain, weakest domains with a drill button, and a review of every question with your answer, the correct answer, explanations, why the others are wrong and AWS sources. Filter to wrong or skipped questions.

### 2026-12-11 · Content batch E
- 40 questions and 40 flash cards on 40 exam-guide topics that had none (#24).
- Bank: 193 published questions and 193 published cards.

### 2026-12-11 · Exam engine API (decision 0014)
- Server side of the exam simulator (#25): start a full SAA-C03 mock (65 questions, 130 minutes, picked by domain weight, unseen first) or a domain drill (10–30 questions, timed at 2 minutes each or untimed).
- The server holds the deadline and the answers. Autosave of answers, flags and time per question; resume after reload; late answers rejected; expired attempts auto-submitted on the next request and by a cron every 15 minutes.
- Results after submit: raw score, Estimated scaled score, per-domain scores, weakest domains, time overall and per question, and the full review with explanations and AWS sources.
- Questions are bundled into the Worker only (`src/worker/questions.generated.json`); the browser never gets answers before submit. Data export and account deletion include exam attempts. D1 migration `0003_exam_attempts`.

### 2026-12-11 · Content batch D: comparison items
- 32 questions and 32 flash cards that compare commonly confused services, one of each for every confusable group (#22). All 32 groups now have a published comparison card and question.
- Bank: 153 published questions and 153 published cards.

### 2026-12-11 · Confusable service groups (decision 0013)
- New `content/coverage/saa-c03-confusables.csv`: 32 groups of services or features that learners mix up, each with the distinction and an AWS source (#20).
- Questions and cards take an optional `compares` list of group ids. content:check rejects unknown ids, warns when a comparison names too few of the group's services, and link-checks group sources.
- content:check prints how many groups have a published comparison card and question, and lists the gaps (errors under `--launch`).

### 2026-12-11 · Flash cards (decision 0012)
- Signed-in home is now **Flash cards**: today's due and new counts, streak and recall, and decks for all SAA-C03 cards, each domain and each service (#16).
- Study screen: show the answer, rate Again / Hard / Good / Easy with the next interval on each button, or "I know this" to skip. Space and 1–4 on the keyboard; tap and swipe on touch.
- Spaced repetition by FSRS (`ts-fsrs`). One session per account that resumes on reload or another device; starting another deck asks first.
- New cards per day setting (default 20). Account moved to its own page in the main menu.
- Data export and account deletion include flash card progress. D1 migration `0002_flash_cards`.

### 2026-12-11 · Privacy policy, terms and your data (decision 0011)
- New pages `/privacy` and `/terms`, readable without signing in and linked from the footer and the sign-in form (#14).
- Account page: "Download my data" (JSON export) and "Delete my account" with a confirm step.
- New API: `GET /api/me/export` and `DELETE /api/me`.
- The app is now called "KloudMikron Training".

### 2026-12-11 · Sign-in email sender
- Sign-in codes come from `noreply@updates.kloudmikron.com.my`, on the domain verified in Resend. `updates@kloudmikron.com.my` was rejected because the root domain isn't set up in Resend (#12).
- When Resend rejects an email, the Worker logs the HTTP status and error name, never the address.

### 2026-12-11 · Production settings and Turnstile (decision 0010)
- Builds and deploys use production settings by default: production mode, sign-in email from `updates@kloudmikron.com.my`, and the custom domain `training.kloudmikron.com.my`. Local development uses `env.dev` (#8).
- The sign-in form shows a Cloudflare Turnstile check in production; each code request uses a fresh token.
- The dev outbox answers only on localhost.

### 2026-12-11 · Focus fix
- First page load no longer moves focus to the page heading, so the skip link is the first Tab stop again (#6). The heading still takes focus after sending a code, signing in and signing out.

### 2026-12-11 · Rename and Cloudflare resources
- Project renamed from `cert-practice` to `training-kloudmikron-com-my` (Worker, D1 database, package, page title, app name).
- `DB` binding points at the remote D1 database `training-kloudmikron-com-my` (apac) with `0001_init` applied.
- Worker secrets `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY` and `AUTH_SECRET` are set; nothing is deployed yet.

### 2026-12-10 · Phase 0 local scaffold (decisions 0004–0008)
- One Worker: Hono API under `/api` + Vite/React SPA with Tailwind v4 and shadcn-style Button, Input, Label; light and dark themes; disclaimer footer.
- D1 migration `0001_init` (users, sessions, login_codes, rate_limits, dev_outbox).
- Email-passcode sign-in per plan D7: hashed codes and sessions, cool-down, per-email/IP limits, same response for unknown emails, Turnstile fails closed in production, real email only with `EMAIL_SENDING=on`.
- `forUser()` helper that refuses unscoped per-user SQL.
- Security headers, no-store, Origin and JSON checks on the API.
- Tests: 18 API tests on a real local D1; Playwright e2e (desktop + Pixel 7) and axe a11y (light + dark) on a fresh local database each run.
- `@cloudflare/vite-plugin` pinned to 1.72.1 (2.x drops `wrangler.jsonc`).
- Docs: PRD, ARCHITECTURE, BACKLOG.

### 2026-12-10 · Owner risk decisions (decision 0003)
- `content:check` now requires equal question and card targets per topic, and fails on targets or live items above `maxPerBullet` (3).
- The launch gate needs equal published questions and cards per topic.
- The legal-copy test's "dumps" pattern now matches exam/brain/question dumps only, not database dumps such as `mysqldump`.
- Fixed broken string literals in `tests/content/checks.test.ts`.

### 2026-12-10 · Content tooling (step 3)
- Added `package.json` (Node ≥ 22, ESM), TypeScript, Vitest, ESLint, Zod, yaml.
- Added `content/exams/saa-c03.json`: guide v1.1, verified 2026-12-10, domains 30/26/24/20, 65 questions / 130 min / 720.
- Added Zod schemas for exams, questions and cards (`scripts/content/schema.ts`).
- Added `npm run content:check` and `content:check:launch`. They check:
  - schema, answer counts, option and item ids, and file names
  - bullet and task ids against the coverage CSV
  - in-scope and out-of-scope services
  - near-duplicates and source links (HTTP 200)
  - per-bullet minimums, mock-exam domain mix (19/17/16/13) and the difficulty mix
- Added the local-only `content:nearcopy` (similarity scores vs the private legacy dump) and `content:legacy-stats` (aggregate format numbers to `docs/legacy-style-stats.md`).
- Added decision 0001 (check modes, bullet ids, calibrated similarity thresholds).
- 31 unit tests.
- Multi-answer stems accept "(Select N.)" (house style per CONTENT_GUIDE) as well as "(Choose N.)".
- Coverage CSV: added a permanent `bullet_id` column (189 ids, 1.1.k1 … 4.4.s7).

### Added (2026-12-10, later)
- Topic id lock (`*.ids.json`) and `npm run content:ids`; content:check now fails on renumbered, missing or hand-made topic ids.
- Legal copy in `src/web/i18n/en.json` (disclaimer, no pass guarantee, Estimated score labels), `tests/legal.test.ts`, README with disclaimer.
