# 0012 · FSRS flash cards, decks and one study session

Date: 2026-12-11 · Status: accepted · Issue #16

## Context
The owner moved flash cards ahead of the exam simulator ("skip exam and focus on flash card
for now"). The plan names ts-fsrs. Cards must work for signed-in users only, keep data per
user, and stay usable by keyboard, screen reader and touch.

## Decision
- **Scheduler:** `ts-fsrs` 6.0.1 with default FSRS-6 weights, `enable_short_term: true` and
  `enable_fuzz: false`, so intervals are predictable and testable. Each card's full FSRS
  state is stored as JSON in `card_states.fsrs`; `due`, `state`, `stability`, `reps` and
  `lapses` are copied into columns for queries.
- **Content:** published cards are bundled into `src/shared/cards.generated.json`
  (`npm run content:bundle`), committed, and imported by the Worker. `content:check` fails
  when the bundle is stale. Only `published` cards are bundled; drafts never reach users.
- **Decks:** all cards for an exam (`SAA-C03`), one domain (`SAA-C03/d1`) or one service
  (`SAA-C03/s/<Service>`).
- **Daily limits:** new cards per day defaults to 20 (0–200) and counts by the learner's
  time zone (default Asia/Kuala_Lumpur). Due reviews are not capped.
- **One session per user:** the server keeps the queue, so a session resumes after reload
  and on another device. Again, or any card due again within 20 minutes, goes back to the
  end of the queue. A rating sent for a card that is no longer current returns 409
  `session_changed` with the latest session; the UI shows "moved on" and the current card.
  Starting another deck asks before replacing the session.
- **Skip ("I know this"):** suspends the card; "Bring back N skipped" restores it as new.
- **Mastered:** stability of 21 days or more. Recall is the share of review-state ratings
  that were not Again over the last 30 days; "Not enough reviews yet" until there is one.
- **Interaction:** Space flips, 1–4 rate after the flip; tap flips and swipe right/left
  rates Good/Again on touch. Rating buttons always show the next interval and are the
  accessible path; gestures are extras. Focus moves to the answer, then to the next card.
- **Your data:** export includes settings, card states, reviews and the active session;
  account deletion removes them.

## Consequences
- Card ids are permanent: renaming one resets learners' progress on it.
- The bundle grows with the deck; past a few thousand cards it should move to D1 or KV.
- Exam simulator and "add missed questions to cards" come in the next iteration.
