# 0001 · Content checks: schema, modes and similarity thresholds

Date: 2026-12-10 · Status: accepted · Owner: Bryan

## Context
Spec §7.4 step 2 and plan D19/D20 require `content:check` to validate items and fail on short topics, off-weight mock exams, near-duplicates and dead source links. They also require a local near-copy check against the private legacy dump bank, plus aggregate format numbers from it, with no question text read.

## Decisions
1. **Schema (Zod, `scripts/content/schema.ts`).** Spec §7.1/§7.2 plus:
   - a required `bullet` field (coverage topic id, e.g. `1.2.k3`)
   - an optional `bullet` on cards
   - AWS-only source hosts (docs.aws.amazon.com, aws.amazon.com, d1.awsstatic.com, repost.aws)
   - single = exactly 4 options and 1 correct
   - multi = 5+ options, 2+ correct, with "(Select TWO.)" (house style, from the AWS samples) or "(Choose TWO.)" in the stem, the number matching the correct count
   - whyWrong for every wrong option and none for correct ones
   - no all/none of the above
   - reviewed/published items need a reviewer different from the author

   Unknown fields fail (`strict`).
2. **Bullet ids.** The coverage CSV has a `bullet_id` column (added 2026-12-10, values `<task>.<k|s><n>`, e.g. `1.2.k3`). Ids are permanent: never renumber; a new bullet takes the next free number. Without the column the parser falls back to row order.
3. **Two modes.**
   - `npm run content:check` (every commit): structural problems are errors; coverage, mock assembly and difficulty mix are warnings.
   - `npm run content:check:launch` (launch gate, Phase 6): the same checks become errors. They are counted on **published** items only.

   The commit check has to stay green while the bank is still being filled.
4. **Domain weights per mock exam** (plan D20 note). Each mock takes 30/26/24/20 of 65 by largest remainder: 19/17/16/13. The bank must hold enough published items per domain to assemble one mock.
5. **Links.** Every non-retired item's sources must return HTTP 200 after redirects. `--no-links` skips this for offline work.
6. **Similarity.** Each pair gets two numbers:
   - phrase containment: the share of the candidate's 3-word phrases found in the other text
   - cosine: content words and word pairs

   `score` is their mean.
   - **Near-copy vs the legacy dump (local only):** reject if score ≥ 0.42 or containment ≥ 0.25; review if score ≥ 0.35.
   - **Near-duplicate inside our bank:** reject if score ≥ 0.6 or containment ≥ 0.5; warn if score ≥ 0.5.

   Items flagged **review** against the dump are treated as rejected. We can't compare texts without opening the dump, so the item is rewritten from scratch or dropped.
7. **Legacy scripts stay local.** `content:nearcopy` and `content:legacy-stats` read `../aws-cert-trainer` (or `LEGACY_BANK_DIR`). They print and store ids and numbers only, and they never run in CI. Their CSV output goes to `.local/`, which is git-ignored.

## Calibration (2026-12-10, numbers only)
Calibration used the SAA dump (1,012 items, 1,581 dump items across all dump files).
- **Cosine alone is a topic measure, not a copy measure.** Distinct dump questions on the same topic already score a median of 0.48, with p90 at 0.64. My first rule (max of the two ≥ 0.5) would have rejected 14 of the 50 focus items for topic overlap alone.
- **Synthetic rewrites.** Each one changed every number, swapped synonyms, dropped words and reversed the options. The texts were built in memory and never printed.

| Rule | Distinct dump pairs flagged | Light rewrites (15% dropped) caught | Heavy rewrites (30% dropped) caught | Focus items flagged |
| --- | --- | --- | --- | --- |
| containment ≥ 0.30 | 6.8% | 99.5% | 73.4% | 0% |
| **mean ≥ 0.42 (chosen, + containment ≥ 0.25)** | 9.5% | 98–100% | 88% | 4% |
| mean ≥ 0.35 (review) | 23.4% | 99.5% | 95.6% | 8% |

Some of the "distinct" pairs are true duplicate variants inside the dump (p99 containment is 0.75), so part of that column is correct flags.

## Consequences
- A paraphrase that keeps the scenario but changes every phrase can get past an automatic check. That is why D19 also forbids opening dump items at all; this check only catches accidents.
- The thresholds live in `scripts/content/similarity.ts`. Recalibrate if the bank's style changes.

## Update 2026-12-10: topic ids are locked
- `content/coverage/<exam>-coverage.ids.json` records every issued `bullet_id` with its text and issue date. `content:check` fails if an id is missing, hand-made, duplicated, on the wrong task or kind, points at different text, or disappears from the CSV.
- New topics get ids only from `npm run content:ids`: it fills empty `bullet_id` cells with the next free number and never renumbers or reuses a retired id.
- Reworded topic: `npm run content:ids -- --accept-text <id>`. Removed topic: `npm run content:ids -- --retire <id>` (questions still pointing at it then fail the check).

## Update 2026-12-10: legal copy is tested
- `src/web/i18n/en.json` holds the exact disclaimer, the no-guarantee line and the "Estimated" score labels. `tests/legal.test.ts` fails if the disclaimer changes, a score label lacks "Estimated", or UI text, content or the README claims affiliation, a pass guarantee, score prediction or real exam questions.
- The repo will hold only the `cert-practice/` project. Nothing from `aws-cert-trainer/` is ported (owner confirmed 2026-12-10).
