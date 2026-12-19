# 0024 · Topic cap raised to 5

Date: 2026-12-19 · Status: accepted (owner request)

- `maxPerBullet` in `content/exams/saa-c03.json` goes from 3 to 5. This carries out the plan in decision 0003.
- `content:check` now fails only on a target or a live item count above 5 per topic.
- Targets in `content/coverage/saa-c03-coverage.csv` are unchanged (81 topics at 3, 108 at 2). Raising them means new content batches. Each raised topic still needs equal question and card targets, and the launch gate still needs equal published counts.
- Why: mocks sample 30/26/24/20 by domain, and d1's 96 questions repeat sooner than the other domains. More items per topic, d1 first, fixes that.
