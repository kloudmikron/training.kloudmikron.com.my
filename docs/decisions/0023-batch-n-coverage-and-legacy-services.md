# 0023 · Batch N: coverage gaps, do-not-recommend services and Snowball distractors

Date: 2026-12-19 · Status: accepted (owner request: close the 4 coverage warnings and the Snowball risk, remove one surplus card).

## Context
After batch M, `content:check` showed 4 coverage warnings: 13 topics under their question minimum, 14 under their card minimum, 2 topics with unequal published question and card counts, and 4 in-scope services with no content (VMware Cloud on AWS, AWS Proton, AWS Service Catalog, AWS Application Discovery Service). Four published questions offered an AWS Snowball device as a wrong option.

## Decision
- **Do-not-recommend services need no content.** A coverage row whose notes contain `STATUS: do-not-recommend` (end of support or closed to new customers, checked against AWS docs) is skipped by the "in-scope services have no published question or card" check. Such a service is never a correct answer, so writing content just to clear the warning would teach a retired service. Today this covers AWS Proton (end of support 2026-10-07), AWS Data Pipeline, AWS Snow Family (no device offered to new customers), VMware Cloud on AWS (no longer resold by AWS since 2024-04-30) and AWS Application Discovery Service (closed to new customers since 2025-11-07); sources are in the coverage CSV notes. Test: `tests/content/checks.test.ts`.
- **Surplus card retired.** Topic 3.3.k7 (database replication) had 3 published cards for 2 questions and a target of 2. `saa-card-0442` (Aurora Auto Scaling) is retired: it is the one least about replication, and the other two cards match the two questions (cross-Region read replica, Aurora global database switchover).
- **Snowball distractors replaced, not retired.** AWS no longer offers Snow Family devices to new customers. Instead of retiring the 4 questions (which would reopen coverage gaps), the Snowball option in each is replaced with a current, still clearly wrong option, and the Snowball source link is removed. Each edited question goes back through verification before it is published again.
- The remaining gaps are closed with new original question/card pairs (batch N), written and verified the usual way.
