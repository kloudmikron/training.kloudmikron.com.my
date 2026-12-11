# 0014 · Exam engine: server-held attempts and estimated scoring

Date: 2026-12-11 · Status: accepted · Issue #25

## Context
The spec (§4) asks for a timed full exam and a domain drill where the server holds the timer
and the answers until submit (plan D5, D17). Published questions live as YAML in `content/`.
The bank is 153 questions on 2026-12-11, enough to assemble a 65-question mock per the domain
quotas, but not the 459 target, so the exam ships labelled beta.

## Decision
- **Questions in the Worker bundle, not D1.** `npm run content:bundle` also writes
  `src/worker/questions.generated.json` (published single and multi questions only, with
  answers). Only Worker code imports it; a unit test fails if `src/web` or `src/shared` does.
  content:check fails when the file is stale. A deploy is a content release, the same as cards.
- **Attempts in D1** (`migrations/0003_exam_attempts.sql`): `exam_attempts` holds the question
  ids, option orders, `started_at`, `ends_at` and, after submit, the score and a results
  snapshot; `exam_answers` holds the autosaved selection, flag and time per question. Both are
  user-scoped (`forUser`) and go with the account.
- **One unfinished attempt per exam and mode per user** (unique partial index). Starting
  another returns 409 `active_attempt`; `replace: true` abandons the old one in the same
  transaction. A full exam and a drill can run side by side.
- **Picking:** questions per domain by weight with largest-remainder rounding (SAA-C03:
  19/17/16/13), no repeats, questions not seen in earlier finished attempts first, then a
  random order. Options are shuffled unless an option refers to another ("both of the above",
  "options A and B").
- **Timing:** full exam uses the official duration (130 minutes). A drill (10–30 questions,
  one domain) is timed at the exam's pace (2 minutes per question) unless the learner turns
  the timer off. Answers after `ends_at` are rejected with 409 `time_up`; an expired attempt is
  auto-submitted on any request that touches it and by a cron sweep every 15 minutes, stamped
  at `ends_at`. Time per question adds the client's reported time, at most 10 minutes per save.
- **Scoring:** all-or-nothing per question. All 65 questions count: the app can't know which
  items AWS leaves unscored, so it doesn't model them. The **Estimated** scaled score is a
  straight line from 100 (0 %) to 1000 (100 %); AWS doesn't publish its method, so the UI
  always says "Estimated" and never predicts a result. Pass/fail is only shown for full
  exams, against the estimated 720 mark.
- **Results are stored at submit** (selection, correct or not, flag and time per question), so
  editing or retiring a question later never changes a past score. The review text comes from
  the current bundle; a retired question shows its score with no review text.
- Answers, explanations, "why wrong" and sources are only in the response of a submitted
  attempt.

## Consequences
- Content changes need a deploy to reach the exam, as with cards.
- The linear estimate is simple and honest; a better model needs real calibration data,
  which we don't have.
