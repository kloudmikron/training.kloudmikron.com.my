# 0003: Owner decisions on the open content risks

Date: 2026-12-10. Decided by the owner. Recorded by Bryan.

1. **Version control: not now.** `cert-practice/` stays without git for the moment. Bryan doesn't run `git init` until the owner asks. Until then there is no history or rollback, so edits stay small and get checked before they're saved.
2. **Human review: on the live service, after launch.** There's no spot-check before publishing. The owner reviews cards and questions on the live app and sends a list of questionable items. Each item on that list goes back to `draft`, comes out of mocks and decks, and is re-checked by Verity against its source. It's then fixed and republished, or retired. Bot review (Quill writes, Verity verifies, the reviewer must not be the author) stays the gate for publishing.
3. **Launch targets: questions and cards match per topic, capped at 3.**
   - Each topic has the same target number of questions and cards (`target_questions` = `target_cards`). `content:check` fails if they differ.
   - The cap is 3 per topic (`maxPerBullet: 3` in `content/exams/saa-c03.json`). `content:check` fails on a target or a live item count above the cap. The owner plans to raise it to 5 later: that's a one-line change to `maxPerBullet`.
   - The launch gate also needs as many published cards as published questions on each topic.
   - Totals: 459 questions and 459 cards (81 topics at 3, 108 at 2). By domain: d1 96, d2 129, d3 106, d4 128.
   - This replaces the earlier targets of 200 questions / 300 cards at launch and the plan of 513 questions / 407 cards. The d1 top-up of about 54 questions is dropped, because all 32 d1 topics are already at the cap. Mocks still sample 30/26/24/20 by domain, so d1's 96 questions repeat sooner across mocks than the other domains do. Raising the cap to 5 fixes that.
