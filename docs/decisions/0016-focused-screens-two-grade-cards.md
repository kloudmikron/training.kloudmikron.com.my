# 0016 · Focused screens and three-button flash cards

Date: 2026-12-12 · Status: accepted

## Context
The owner asked for each screen to have very few buttons, since the app is for focused study,
and for flash cards to show only the question, the answer and whether you knew it: three
buttons in all, including skip. The card screen had Again, Hard, Good, Easy (each with a "next
in" time), plus "I know this", hint lines and a key legend.

## Decision
- **Flash card answer side: Not yet / Got it / Skip, I know this.** Not yet sends FSRS
  `Again` (1) and Got it sends `Good` (3). Hard and Easy are no longer offered. The server and
  scheduler are unchanged and still accept 1 to 4, so this can be reverted in the UI alone.
  FSRS works well with two grades; new cards rated Got it pass through the normal learning
  step, so they come back once more in the session before they count as done.
- **Keys:** Space shows the answer, 1 Not yet, 2 Got it, 3 Skip. Swipe right is Got it, left is
  Not yet. Keys are described to screen readers, not printed on screen.
- **Next-review times, hint text and the key legend are removed** from the card screen.
- **Focus screens** (study session, exam attempt) hide the main menu.
- **Folded sections** keep secondary actions one tap away: Study one topic and Settings on the
  flash-card home, How it works on Exams, and Review answers inside the exam question list
  (the bottom bar keeps only Previous and Next/Review).
- **Mobile:** bottom tab bar, 56 px primary buttons, sticky action bars. See `docs/DESIGN.md`.

## Consequences
- Fewer grades means slightly less precise scheduling for cards that were "hard but right";
  accepted for a simpler choice.
- Tests now open the folded sections before using what is inside them.
