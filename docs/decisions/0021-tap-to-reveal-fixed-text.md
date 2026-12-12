# 0021 · Tap to reveal, one text size, no skip

Date: 2026-12-12 · Status: accepted (owner request). Replaces the text fitting in decision 0017.

## Context
Auto-fitting text (decision 0017) shrank the question and the answer to different sizes, which looked uneven. The Show answer button repeated what tapping the card already did, and the Skip button added clutter to a screen meant to have very few buttons.

## Decision
- Tap or click anywhere on the card to reveal the answer; Space still works. Below the card, a quiet "Tap to reveal" line (a real button, so keyboard and screen-reader users have a control) keeps the layout steady.
- The card flips both ways: one side shows only the question, the other only the answer, and tapping (or Space) switches between them. Once the answer has been seen, Not yet and Got it stay available on either side. Tapping a source link opens it and does not flip.
- Update: "Tap to flip" sits inside the card, under a scrolling text area. Not yet and Got it show below the card from the start, so a card can be rated without flipping. The study header is just a back-arrow icon; the deck name is kept for screen readers only.
- Question and answer use one fixed size (`text-lg`). No auto-fitting; a long card scrolls inside itself, and the page still never scrolls.
- Skip ("I know this") and key 3 are removed. The answer side has two buttons: Not yet and Got it. Cards skipped earlier can still be brought back from the deck list, and the server keeps its skip endpoint for that.

## Tests
`tests/e2e/cards.spec.ts` (two choices, real tap flips, swipe rates), `tests/e2e/layout.spec.ts` (fits 360×640 and 390×844), `tests/a11y/pages.spec.ts`.
