# 0013 · Confusable service groups

Date: 2026-12-11 · Status: accepted · Issue #20

## Context
The owner asked whether the bank tests telling similar services apart, for example RDS vs
Aurora Serverless. Coverage is tracked per exam-guide bullet and per service, so a topic can
be fully covered without any item that compares the services people mix up. In the bank on
2026-12-11 only 2 of 242 items mentioned Aurora Serverless and 8 of 121 cards compared
services.

## Decision
- `content/coverage/saa-c03-confusables.csv` (UTF-8 with BOM) lists confusable groups with
  columns `group_id`, `compares` (the things compared; may be features of one service),
  `services` (exact coverage names), `distinction` (one line) and `sources` (AWS pages,
  semicolon-separated). The exam config points to it with `confusablesFile`.
- The first list has 32 groups, chosen from the SAA-C03 exam guide's in-scope services and
  the AWS decision guides, FAQs and whitepapers that compare them. Each source returned 200
  when the list was written.
- Questions and cards take an optional `compares: [group_id]`. An item that compares names at
  least two of the group's services, or the one service when the group is its features.
- content:check errors on an unknown id, a group service that is not a coverage name or is out
  of scope, a non-AWS source or a broken source link; it warns when an item names too few of
  the group's services.
- Each group needs at least one published comparison card and one published comparison
  question. The check reports the groups that miss either: a warning normally, an error under
  `--launch`.
- Comparison items still belong to one coverage bullet, so they count toward the 459/459
  target and the cap of 3 per topic (decision 0003). No separate quota.

## Consequences
- Batch D writes one comparison card and one comparison question per group (32 + 32).
- Adding a group later is one CSV row; the check then shows it as a gap until items exist.
- `compares` is not shipped in the card bundle yet; decks by group can come later if useful.
