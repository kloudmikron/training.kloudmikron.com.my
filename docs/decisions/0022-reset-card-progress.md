# 0022 · Reset flash card progress

Date: 2026-12-19 · Status: accepted (owner request, issue #56).

## Context
Learners want to start their flash cards again from scratch, for example after a long break or before a second exam attempt. Until now the only way was to delete the whole account.

## Decision
- `POST /api/cards/reset` with body `{ "confirm": true }` deletes, for the signed-in user only, their `card_states`, their active `card_sessions` row and their `reviews` rows in one D1 batch. Every card is new again and the daily new-card limit applies as usual.
- The review log is deleted too, even though it is append-only for normal use (plan D18). Keeping it would leave a streak, a "Done today" count and a retention figure for cards that now show as new, which is confusing, and the user asked for their progress to go. Data minimisation also favours deleting it.
- Kept: `user_settings` (new cards per day, time zone) and all exam attempts.
- No schema change and no migration. The usual same-origin JSON checks apply; the `confirm: true` body stops an empty or accidental request.
- UI: a "Reset progress" button inside the flash card Settings panel, never on the study screen. (Since 2026-12-19, #58: the panel is the Flash cards section of the Account screen.) It opens an inline confirm panel that says what is lost and that it can't be undone. Focus moves to Cancel; Esc or Cancel closes it and returns focus to the button. After a reset a status message is announced and the counts refresh.

## Tests
- `tests/worker/cards.test.ts`: 401 signed out, 400 without `confirm`, 415 non-JSON, 403 cross-origin; clears only the caller's rows, keeps settings and the other user's data.
- `tests/e2e/cards.spec.ts`: Cancel/Esc keep progress, confirming makes every card new and ends the session.
