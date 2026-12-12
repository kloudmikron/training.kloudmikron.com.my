# 0017 · The study screen fits one screen, with no scrolling

Date: 2026-12-12 · Status: accepted (owner request); text fitting replaced by decision 0021

## Context
On a phone the flash-card screen scrolled: the card, the buttons and the footer were taller than the screen. The owner wants the study screen to be one full screen with no scrolling, with text that scales to keep everything in view.

## Decision
- On `/study` the app is exactly one screen tall (`h-dvh`); the page itself never scrolls.
- Order, top to bottom: app name (compact), deck name and Back to decks, progress, the card, the three buttons. The card takes whatever height is left.
- Card text shrinks to fit (`useFitText`): the card's font scale starts at 1 rem and steps down by 0.05 to a floor of 0.7 rem, so the question never goes below 14 px. It re-fits when the card, the answer or the window size changes.
- If a card is still too long at the floor, the card scrolls inside itself; text is never cut off. Content guidelines keep cards short, so this should be rare.
- The footer (disclaimer, legal links, theme switch) is not shown on the study screen. It still shows on every other screen: sign-in, flash-card home, exams, account and the legal pages.
- Same pass: deck rows, the service picker and the drill pickers no longer wrap unevenly or run past the screen edge on phones.

## Tests
`tests/e2e/layout.spec.ts`: at 360×640 and 390×844 the study page does not scroll, front and back, and the card and every button are fully on screen. At 320 and 390 px wide nothing on the home or exams screens sticks out past the edge.
