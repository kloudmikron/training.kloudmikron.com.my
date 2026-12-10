# SAA-C03 coverage matrix

Status: draft (Quill, 2026-12-10). It lists topics only. No questions or cards yet.

## Source

| Field | Value |
| --- | --- |
| Exam | AWS Certified Solutions Architect - Associate (SAA-C03). Still current: there is no successor and no new-version notice on the certification page. |
| Guide version | **1.1**, published 2026-10-29. Version 1.0 was published 2026-08-28 (guide Revisions page). |
| Checked on | 2026-12-10 |
| Certification page | https://aws.amazon.com/certification/certified-solutions-architect-associate/ |
| Exam guide | https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.html |
| Domain pages | `.../solutions-architect-associate-03-domain1.md` through `-domain4.md` (same folder) |
| In scope / out of scope | `.../saa-03-in-scope-services.md`, `.../saa-03-out-of-scope-services.md` |
| Revisions | `.../saa-03-revisions.md` |
| Technologies and Concepts | `.../saa-technologies-concepts.md` (read 2026-12-10) |
| Mentions of AWS Services | `.../saa-service-mentions.md` (read 2026-12-10), which points to https://aws.amazon.com/certification/policies/general-information/ for the short-name list |
| Exam facts | 65 questions (50 scored, 15 unscored), 130 minutes, pass mark 720 on a 100-1,000 scale, multiple choice and multiple response |

## What the two extra guide pages add (read 2026-12-10)

**Technologies and Concepts** lists 13 areas that "might appear on the exam" (non-exhaustive; order is no sign of weight): compute, cost management, database, disaster recovery, high performance, management and governance, microservices and component delivery, migration and data transfer, networking/connectivity/content delivery, resiliency, security, serverless and event-driven design principles, and storage. Every area already maps to existing bullets, so **no bullet row changed**:

| Area | Main tasks in the CSV |
| --- | --- |
| Compute | 3.2, 4.2 |
| Cost management | 4.1-4.4 |
| Database | 3.3, 4.3 |
| Disaster recovery | 2.2 |
| High performance | 3.1-3.5 |
| Management and governance | 1.1, 2.2, 4.x (Cost Explorer, Budgets, Organizations, Config) |
| Microservices and component delivery | 2.1 |
| Migration and data transfer | 3.5, 4.1 |
| Networking, connectivity, content delivery | 1.2, 3.4, 4.4 |
| Resiliency | 2.1, 2.2 |
| Security | 1.1-1.3 |
| Serverless and event-driven design | 2.1, 3.2 |
| Storage | 3.1, 4.1 |

**Mentions of AWS Services on the Exam** says the exam uses official short names for services whose full names contain an abbreviation or a parenthesis (for example Amazon SNS, not "Amazon Simple Notification Service (Amazon SNS)"). The exam's Help feature lists short and full names. Some names are never expanded (Amazon API Gateway, Amazon EMR), and the exam may use other abbreviations the target candidate should know. The short-name list on the AWS Certification general-information page (checked 2026-12-10) has 24 entries, including AWS DMS, Amazon EBS, Amazon EC2, Amazon ECR/ECS/EKS/EFS, IAM, Amazon Keyspaces, AWS KMS, AWS Managed Microsoft AD, AWS Private CA, Amazon RDS, Amazon S3, AWS SAM, AWS SCT, Amazon SES, Amazon SNS, Amazon SQS, AWS STS and Amazon VPC. **Effect on items:** write those short names in stems and options. The CSV `services` column already uses them, so **no mapping changed**. Out-of-scope names on that list (for example AWS CDK) still never appear.

## Live service-list check (2026-12-10)

Compared both CSV service blocks, by script, against the live pages `saa-03-in-scope-services.md` and `saa-03-out-of-scope-services.md`:

- In scope: 119 list entries (Amazon Redshift appears twice) = 118 unique services. All 118 CSV rows match the names and categories exactly. **No differences.**
- Out of scope: 36 entries in 14 categories. All 36 CSV rows match. **No differences.**
- Revisions page: still v1.0 (2026-08-28) and v1.1 (2026-10-29). v1.1 removed Amazon Elastic Transcoder from the in-scope list, and AWS DeepComposer, Amazon DevOps Guru, Amazon Elastic Inference, Amazon Managed Blockchain and Amazon Sumerian from the out-of-scope list.

## Service status checks (2026-12-10)

The four services below are still on the v1.1 in-scope list. Their status comes from AWS documentation checked today. Each CSV row's `notes` starts with `STATUS:`.

| Service | Status | What AWS says | Source |
| --- | --- | --- | --- |
| AWS Proton | **do-not-recommend** | End of support on 2026-10-07. After that date the console and Proton resources can't be accessed; deployed infrastructure stays. | https://docs.aws.amazon.com/proton/latest/userguide/Welcome.html |
| Amazon Glacier standalone vaults (original 2012 vault API) | **do-not-recommend** (vaults) / **keep** (S3 Glacier storage classes) | The vault-based service no longer accepts new customers. Existing data stays accessible, and no migration is required. AWS recommends the S3 Glacier storage classes. | https://docs.aws.amazon.com/amazonglacier/latest/dev/introduction.html |
| AWS Snow Family | **flag-legacy** | Snowball Edge is no longer available to new customers, and AWS no longer offers any Snow Family device for new customers to order. Existing customers aren't affected. AWS points to DataSync, AWS Data Transfer Terminal, partners, or Outposts for edge compute. | https://docs.aws.amazon.com/snowball/latest/developer-guide/snowball-edge-availability-change.html (also on https://docs.aws.amazon.com/snowball/latest/developer-guide/whatisedge.html) |
| AWS Data Pipeline | **do-not-recommend** | No longer available to new customers. Existing customers can continue. Maintenance mode: no new features or Region expansion. AWS gives migration paths to AWS Glue, Step Functions and Amazon MWAA. | https://docs.aws.amazon.com/datapipeline/latest/DeveloperGuide/what-is-datapipeline.html, https://docs.aws.amazon.com/datapipeline/latest/DeveloperGuide/migration.html |

How to use the labels:
- **keep:** normal item.
- **flag-legacy:** still in the guide. Test it only as a concept or in an existing-customer scenario. Never make it the correct answer for a new-customer design. Every such item gets the `legacy` tag so the freshness job (spec 7.4.5) can find it.
- **do-not-recommend:** never the correct answer. Data Pipeline may appear as a distractor or as a "migrate away from" scenario. Proton is past end of support, so don't use it at all, not even as a distractor. Glacier vault items aren't written; archive items use S3 storage classes and lifecycle rules.

The Proton FAQ URL (https://aws.amazon.com/proton/faqs/) now redirects to the AWS home page, so it isn't used as a source.

CSV changes from these checks: notes on 4 service rows and on 6 bullet rows (4 Snow Family bullets and 2 S3 Glacier bullets). Target cards: AWS Proton went from 1 to 0, and AWS Snow Family from 3 to 1.

## File: `saa-c03-coverage.csv`

Encoding is UTF-8 with BOM. It has 343 data rows:

- **189 bullet rows.** `bullet_type` is `knowledge` or `skill`. The bullet text is copied word for word from the guide. `services` holds the services named in the bullet, plus the obvious primary service where the bullet names none.
- **118 in-scope service rows.** `bullet_type` is `service`. The guide lists Amazon Redshift under both Analytics and Database, so it gets one row. The domain and task columns are blank. `target_questions` is 0 because questions are counted on bullets. The content check should still require every in-scope service to appear in at least one question or card.
- **36 out-of-scope rows.** `bullet_type` is `out_of_scope_service`. They are never tested and never used as distractors. IoT counts as one row ("all services").
- `notes` flags thin areas taken from `aws-cert-trainer/explanations/focus/gaps.md`. That file is the legacy coverage map and is used for topic choice only. "Thin" means the legacy bank had few or no items on the topic.

## Totals per domain

| Domain | Weight | Tasks | Knowledge | Skills | Bullets | Thin-flagged | Question target | Bullet cards |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| d1 Design Secure Architectures | 30% | 3 | 15 | 17 | 32 | 8 | 96 (3 per bullet) | 32 |
| d2 Design Resilient Architectures | 26% | 2 | 28 | 15 | 43 | 8 | 129 (3 per bullet) | 43 |
| d3 Design High-Performing Architectures | 24% | 5 | 28 | 22 | 50 | 6 | 106 (2, or 3 if thin) | 50 |
| d4 Design Cost-Optimized Architectures | 20% | 4 | 36 | 28 | 64 | 8 | 128 (2 per bullet) | 64 |
| **Total** | | **14** | **107** | **82** | **189** | **30** | **459** | **189** |

**Cards:** 189 concept cards (1 per bullet) plus 221 service cards. Core services get 3 cards each, other services 1, and AWS Data Pipeline 0. That came to 410 cards. After the 2026-12-10 status checks (Proton 1 → 0, Snow Family 3 → 1) the total is **407 cards** (D20 target is about 400).

**Questions:** **459** at 2-3 per bullet. D20's target is about 500.

## Conflict between D20 and the guide's bullet counts (needs a decision)

The 2-3 questions per bullet rule cannot also meet the 30/26/24/20 domain weights. The bullets are spread unevenly: d1 has the highest weight but the fewest bullets, and d4 has the lowest weight but the most.

| Domain | Weight share of 500 | 2-3 per bullet range | Planned | Planned share |
| --- | --- | --- | --- | --- |
| d1 | 150 | 64-96 | 96 | 20.9% |
| d2 | 130 | 86-129 | 129 | 28.1% |
| d3 | 120 | 100-150 | 106 | 23.1% |
| d4 | 100 | 128-192 | 128 | 27.9% |

Even at 2 per bullet, d4 is over its share (128 > 100). Even at 3 per bullet, d1 is under its share (96 < 150). There are two ways to fix this:

- **A (recommended):** Keep the per-bullet minimum in the bank, and apply the domain weights when the exam is assembled, by sampling 30/26/24/20 per mock exam. Add about 54 more d1 questions (bringing d1 to about 150) so mocks have enough unique d1 items. The bank would then hold about 513 questions.
- **B:** Keep a bank-level domain-weight check, and allow some bullets to go above 3 questions (d1) and some below 2 (d4). This breaks the D20 minimum.

The CSV currently uses the per-bullet targets shown above. Option A only adds the d1 top-up. It doesn't change any row.

**Update 2026-12-10 (owner, decision 0003):** card targets now equal question targets on every row, and every row is capped at 3. The totals are 459 questions and 459 cards. The d1 top-up is dropped (d1 is already at the cap), and domain weights are applied when each mock is assembled.

## Surprises and changes to watch

- **Guide v1.1** is the current version (2026-10-29). Our legacy coverage map already used v1.1. That changelog removed Elastic Transcoder from the in-scope list.
- **Renamed services:** **Amazon Quick** replaces the Amazon QuickSight name in the guide, and **Amazon SageMaker AI** replaces Amazon SageMaker. Items must use the current names.
- **In scope but legacy:** AWS Data Pipeline, AWS Proton, Snow Family and standalone Glacier vaults. See "Service status checks" above (checked 2026-12-10).
- **Not in the service list:** AWS Elastic Disaster Recovery and Local Zones. The legacy gap list mentions both. Treat them as concepts under the DR and distributed computing bullets, not as primary services.
- The guide says both service lists are "non-exhaustive and subject to change".
- The Italian-language version of the exam is retired after 2026-12-31. This doesn't affect our content.

## How the CSV was built

The CSV was generated by a script in Quill's workspace (`scripts/build_cov.py`), with the guide text entered by hand. Each bullet's wording was checked against the guide pages listed above. On 2026-12-10 the status notes and card targets above were patched straight into the CSV. That script doesn't have them yet, so if you regenerate the CSV from it, those notes and targets will be lost.
