# 0025 · Exclude services instead of topic and service decks

Date: 2026-12-19 · Status: accepted (owner request)

- The Flash cards screen has one deck: all cards for the exam. The "Study one topic" and "Study one service" pickers are gone, and so is the "Replace your current session?" prompt, which only those pickers could trigger.
- Account › Flash cards has **Services to study**: a checkbox per service, all ticked by default, with Include all, Untick all and Save services.
- A card is left out when **any** of its services is unticked, so unticking a service means you never see it. Counts on Flash cards (due, new, mastered, skipped) follow the choice.
- Stored per user in `user_settings.excluded_services` (JSON array, default `'[]'`), migration `0004_excluded_services.sql`. It is additive: existing users keep every service in. Unknown names are rejected on save and dropped on read, so a renamed or retired service never hides cards.
- Kept in the API: domain and service deck ids still work, so a session started on one before this change can be finished. Each service's total in the overview ignores exclusions, so the list keeps the full count.
- The account data export includes the excluded services.
