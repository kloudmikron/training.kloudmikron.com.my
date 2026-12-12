# Content guide: SAA-C03 questions and flash cards

Status: draft v0.2 (Quill, 2026-12-10; v0.2 adds the `bullet` field). Spec: `../../AGENT_INSTRUCTIONS.md` §2, §4.2, §7. Plan: `PLAN-cloudflare.md` D19 and D20. Where this guide and the spec differ, the spec wins.

This guide sets the house style for every SAA-C03 item. It is calibrated against two sources only:

1. **SAA-C03 exam guide v1.1** (published 2026-10-29, checked 2026-12-10), in particular the "Response types" section of the exam guide, the Technologies and Concepts page and the Mentions of AWS Services page.
   https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.html
2. **AWS's official public SAA-C03 sample exam questions** (10 questions with an answer key, PDF footer dated 2022, downloaded 2026-12-10).
   https://d1.awsstatic.com/training-and-certification/docs-sa-assoc/AWS-Certified-Solutions-Architect-Associate_Sample-Questions.pdf

The certification page (https://aws.amazon.com/certification/certified-solutions-architect-associate/) also links the Skill Builder exam-prep set. That set needs a sign-in, so it wasn't used. The legacy dump banks are never used for anything (spec §2.1, plan D19).

**No sample question text appears in this guide.** The section "What the samples show" gives only counts and patterns, which a script measured. Every example in this guide is made up.

---

## 1. What the samples show (measured 2026-12-10)

| Measure | Official samples (n = 10) | House target |
| --- | --- | --- |
| Single-answer questions | 7 (4 options each) | about 75% |
| Multi-answer questions | 3 (5 options each, all "pick 2") | about 25% (range 20-30%) |
| Multi-answer wording | `(Select TWO.)` at the end of the question sentence | `(Select TWO.)`, see 3.2 |
| Stem length | 33-97 words, median about 62, mean about 66 | 40-90 words; hard items can go to 120 |
| Sentences in the stem | 2-6, usually 3-4 | 2-5 |
| Option length | 7-60 words, median 13 | 5-35 words; options within ±40% of each other |
| Who the stem is about | "A company ..." (6 of 10) or "A solutions architect ..." (all 10 mention the role) | same |
| Final sentence | A direct question: "Which solution/approach/actions ...?", sometimes "... will meet these requirements?" | same |
| Constraint words | Requirements given as plain facts: "must", "cannot", "needs to", "without" | same |
| Uppercase qualifiers (MOST, LEAST) | None in these 10 | Use one only when two options would work without it (see 2.2) |
| "All/None of the above" | None | Never |
| "Always" / "never" in options | None | Never |
| Answer key explanations | 30-130 words, median about 58. They explain why the answer is right and sometimes why one option is wrong. No links. | Ours go further: explanation, plus whyWrong for every wrong option, plus a doc link (spec 7.1) |

From the exam guide's "Response types" section:
- **Multiple choice:** one correct response and three incorrect responses (distractors).
- **Multiple response:** two or more correct responses out of five or more options.
- Distractors are "response options that a candidate with incomplete knowledge or skill might choose". They are "generally plausible responses that match the content area".
- The exam has no penalty for guessing, and all items are all-or-nothing. Our scoring is the same (spec 4.4).

From the Mentions of AWS Services page: the exam uses **official short names** (Amazon SNS, Amazon EC2, AWS KMS, IAM). It doesn't expand names that are always abbreviated (Amazon API Gateway, Amazon EMR). The short-name list is at https://aws.amazon.com/certification/policies/general-information/.

---

## 2. Stem patterns

### 2.1 Shape
1. **Context (1-2 sentences):** who the company is and what runs today. Give concrete numbers when they matter, such as "about 4 TB a day" or "a 15-minute recovery point".
2. **Requirement (1-2 sentences):** what must change or be true. State each constraint as a plain fact with "must", "needs to", "cannot" or "without".
3. **Question (1 sentence):** "Which solution will meet these requirements?" or "Which solution will meet these requirements with the LEAST operational overhead?" For multi-answer, add `(Select TWO.)`.

Rules:
- Test **one task statement** (one CSV bullet). The `task` field must match it, and `bullet` holds that row's `bullet_id` (for example `1.1.k1`).
- Make every fact in the stem do work. A detail that no option hinges on is padding, so cut it.
- Write "a solutions architect" and "a company". Don't use names, brands or real customers.
- Use the short service names from the AWS Service Names list. Use current names: **Amazon Quick** (not QuickSight), **Amazon SageMaker AI** (not SageMaker), and **S3 Glacier Instant Retrieval / Flexible Retrieval / Deep Archive** for storage classes.
- Use in-scope services only (`content/coverage/saa-c03-coverage.csv`, `bullet_type=service`). Out-of-scope services never appear, not even as distractors.
- Follow the CSV `STATUS:` notes. A **do-not-recommend** service is never correct (AWS Proton isn't used at all). A **flag-legacy** service (Snow Family) is never correct for a new-customer design, and the item gets the `legacy` tag.

### 2.2 Qualifier keywords
Use these exact forms, in UPPER CASE, in the question sentence:

| Keyword | Use it when the deciding factor is | Typical winning trait |
| --- | --- | --- |
| MOST cost-effective | price at equal function | right-sized, serverless, tiered storage, Savings Plans or Spot where interruption is fine |
| LEAST operational overhead | effort to run and maintain | managed or serverless service, native feature over custom code |
| MOST secure | strength of control | least privilege, encryption with KMS, private connectivity, no long-lived keys |
| MOST highly available / MOST resilient | failure tolerance | Multi-AZ, multi-Region, health-checked failover |
| LEAST latency / MOST performant | speed | caching, edge, the right instance or storage type |
| FEWEST steps / LEAST amount of change | how much work a migration takes | lift-and-shift options, configuration over re-architecture |

- Add a qualifier **only** when two or more options would meet the plain requirements. The qualifier then decides between them. If only one option works, leave the qualifier out (the official samples do this).
- One qualifier per question. Never combine them (no "MOST secure and MOST cost-effective").
- House share: about 50-60% of questions carry a qualifier. That's more than the 10 samples, but it matches the spec's §7.3 keyword rule.

### 2.3 Made-up stem examples (house style only)

> A company stores database credentials for an Amazon RDS for MySQL DB instance in a configuration file on Amazon EC2. A new security policy says the password must change every 30 days, and no application code can hold the password. Which solution will meet these requirements with the LEAST operational overhead?

> A media company keeps raw video files in Amazon S3. Files are read often for 60 days, then almost never, but they must be retrievable within 12 hours for 7 years. Which storage approach is the MOST cost-effective?

---

## 3. Answer types

### 3.1 Single answer
- 4 options with exactly 1 correct. `type: single`, and `correct` has 1 entry.

### 3.2 Multi answer
- 5 options with exactly 2 correct (`(Select TWO.)`), or 6 options with exactly 3 correct (`(Select THREE.)`). The samples use only TWO, so THREE is rare (under 5% of the bank).
- The wording is **`(Select TWO.)`**, the form in the official samples. It goes at the end of the question sentence, after the question mark. `content:check` accepts both `(Select N.)` and `(Choose N.)` and requires N to match the number of correct answers.
- Each correct option must be needed on its own. If the two correct options are halves of one action (for example "create X" and "attach X"), they have to work only together, and each wrong option has to fail on its own merits.
- `type: multi`, and `correct` has 2 or 3 entries.

### 3.3 Share
About 75% single and 25% multi in each domain. `content:check` should warn outside 20-30%.

---

## 4. Options

- **Plausible:** a candidate with partial knowledge could pick it. Use real, in-scope AWS services, features and settings that apply to the content area.
- **One clear failure each:** every wrong option breaks a stated requirement or is clearly worse on the qualifier. That failure goes into `whyWrong`.
- **Similar length and style:** keep options within about ±40% of each other's length. Make the correct option neither the longest nor the most detailed one more often than chance (`content:check` can track the position and length of `correct`).
- **Same grammatical form:** all options start with a verb ("Configure ...", "Use ...") or all are noun phrases.
- **Never:** "All of the above", "None of the above", "always", "never", jokes, made-up services or features, deprecated names, or options that point to another option.
- **No giveaways:** don't repeat a stem keyword only in the correct option, and don't hedge only in the wrong ones.
- Option IDs are `a`-`d` (single) or `a`-`e`/`a`-`f` (multi). The app shuffles option order per attempt (spec 4.4), so don't write "Both A and B".

---

## 5. Difficulty: the 30 / 50 / 20 mix

Each domain should be about **30% easy (1), 50% medium (2), 20% hard (3)** (spec 7.3, D20). `content:check` reports the mix per domain.

| Level | Working definition | Typical signs |
| --- | --- | --- |
| **1 Easy** | One clear constraint. Picking the answer needs one service fact. Distractors are services from the same area that don't fit the job. | 40-60-word stem. No qualifier, or an obvious one. Example: picking the service that stores secrets with built-in rotation. |
| **2 Medium** | Two or three constraints. Most options are real ways to do the task, and each wrong one fails exactly one constraint. Often uses a qualifier. | 60-90-word stem. Example: two working archive designs, where the qualifier "MOST cost-effective" and a retrieval time decide between them. |
| **3 Hard** | Three or more interacting constraints, a multi-service design, or a behaviour detail (limits, failover, consistency, encryption scope). Two options look correct until one detail rules one out. | 80-120-word stem, or multi-answer with closely matched options. Example: cross-account, cross-Region DR with a KMS key detail that rules out one option. |

Calibration: the 10 official samples sit mostly at levels 1 and 2. Level 3 is ours, for the top 20%. Don't make an item hard by being obscure: limits and quotas must appear in AWS docs and matter to a design decision.

---

## 6. Explanation, whyWrong and sources

- `explanation`: 40-120 words. Say which requirement each part of the answer meets, and why it's the best choice under the qualifier. Use current AWS behaviour only.
- `whyWrong`: one entry for **every** wrong option ID, 15-60 words each. Name the requirement it fails. "This is wrong" alone doesn't count.
- `sources`: at least one URL on `docs.aws.amazon.com` or `aws.amazon.com` (user guides, FAQs, whitepapers, the Well-Architected Framework). Link to the page that proves the deciding fact. Every link must return 200 (`content:check`).
- Never cite blogs from outside AWS, forums, dumps or course sites.
- Facts that change over time (limits, prices, service status) cite the page they come from, and the item gets `tags: [volatile]` so the freshness job (spec 7.4.5) can find it.

---

## 7. Flash cards

SAA-C03 is a solutions architect exam: it tests whether you can read a client's situation and pick the solution that fits. Cards train the same skill, so they are scenario-first (owner rule 2026-12-12, decision 0019). The front gives a client's need, constraint or pain point and asks what to implement. The back gives the solution that fits and the deciding reason. No figure-recall cards: a percentage, limit or duration is never the thing to remember. It may appear on the back only when it decides the fit. Each card covers one decision.

| Type | Use | Made-up example |
| --- | --- | --- |
| `scenario` | default: client need → fitting solution | Front: "Private subnets must reach Amazon S3 without a NAT device or internet path. Which VPC feature?" Back: "A gateway VPC endpoint for S3." |
| `basic` | a deciding difference between confusable choices, asked as a choice | Front: "A client needs secrets rotated on a schedule without custom code. Secrets Manager or Parameter Store?" Back: "Secrets Manager: built-in scheduled rotation." |
| `cloze` | the name of the fitting service or feature inside a scenario sentence, never a number | "To cut database failover time for many short-lived Lambda connections, put {{c1::Amazon RDS Proxy}} in front of the database." |

- `back` is under 40 words. `hint` is optional and doesn't give the answer away.
- Scenario cards list the other workable ways in `alternatives`, ordered from simplest to most complex. `back` stays the best fit for the stated need. Each alternative has `answer`, a one-line `note` on the trade-off and its own AWS `source`, and is verified like the answer (owner rule 2026-12-12, decision 0018). Made-up example for "run a check on a schedule": Route 53 health checks (no code, up/down only) → EventBridge schedule + Lambda (you write the check).
- Acronyms: write the full meaning with the acronym, full form first, on the first mention on each side of a card and in each question's stem, options and explanation: "Recovery Point Objective (RPO)". In a cloze card the blank hides both together: `{{c1::Recovery Point Objective (RPO)}}` (owner rule 2026-12-12).
- `deck` is `SAA-C03/<domain>/<Service short name>`, for example `SAA-C03/d1/AWS KMS`.

### 7.1 Comparison items (confusable groups, decision 0013)

`content/coverage/saa-c03-confusables.csv` lists sets of services or features learners mix up (RDS vs Aurora vs Aurora Serverless, SQS vs SNS vs EventBridge, ALB vs NLB vs GWLB, …). Each group has an id, the things compared, the coverage service names, the distinction in one line and the AWS page that explains it.

- A comparison card or question names the group in `compares: [<group_id>]` and lists at least two of the group's services in `services` (one is enough when the group is features of one service, such as load balancer types).
- A comparison card says what decides between them, for example "Spiky or unknown load and you want capacity to follow it → Aurora Serverless v2; steady load on a fixed instance class → provisioned Aurora."
- A comparison question puts the group's members in the options and makes the scenario's deciding detail the reason one wins. `whyWrong` says which detail rules out each other member.
- Comparison items still belong to one coverage bullet and count toward its targets and the cap of 3.
- content:check reports each group with no published comparison card or question; under `--launch` that is an error.

---

## 8. Schemas and file layout

### 8.1 Files
```
content/
  questions/saa-c03/<domain>/<id>.yaml   # e.g. content/questions/saa-c03/d1/saa-d1-0001.yaml
  cards/saa-c03/<id>.yaml                # e.g. content/cards/saa-c03/saa-card-0001.yaml
  coverage/saa-c03-coverage.csv
  coverage/saa-c03-confusables.csv     # confusable groups (section 7.1)
  CONTENT_LOG.md
```
- Question IDs are `saa-<domain>-<4 digits>` (`saa-d3-0042`). Card IDs are `saa-card-<4 digits>`. IDs are never reused, even after an item is retired.
- One item per file. The file name is the `id`. The files are UTF-8.

### 8.2 Question (spec 7.1)
```yaml
id: saa-d1-0001
exam: SAA-C03
domain: d1
task: "1.1"
bullet: "1.1.k1"         # bullet_id from the coverage CSV (permanent)
services: [AWS Secrets Manager, Amazon RDS]
difficulty: 1            # 1 easy · 2 medium · 3 hard
type: single             # single | multi | ordering | matching | case_study
caseStudyId: null
stem: "..."
options:
  - { id: a, text: "..." }
  - { id: b, text: "..." }
  - { id: c, text: "..." }
  - { id: d, text: "..." }
correct: [b]
explanation: "Why the correct answer is best."
whyWrong: { a: "...", c: "...", d: "..." }
sources: ["https://docs.aws.amazon.com/..."]
tags: [secrets, rotation]
compares: []             # confusable group ids (section 7.1), optional
alternatives:            # scenario cards only, simplest first
  - answer: "..."
    note: "trade-off in one line"
    source: "https://docs.aws.amazon.com/..."
status: draft            # draft | reviewed | published | retired
author: agent
reviewer: null
createdAt: 2026-12-10
reviewedAt: null
examGuideVersion: "1.1"
```
SAA-C03 uses only `single` and `multi`. The guide has no ordering, matching or case-study items.

Extra house rules on top of the spec:
- `services` values use the exact names in the coverage CSV.
- `task` is a task ID that exists in the CSV.
- `bullet` is required. It is a `bullet_id` from the CSV's last column (`1.1.k1` … `4.4.s7`) whose task matches `task`. IDs are permanent: never renumber them, and a new bullet takes the next free number.
- `whyWrong` keys are exactly the option IDs not in `correct`.
- `status` is always `draft` when an item is written. Only Verity's check moves it to `reviewed`.
- `examGuideVersion: "1.1"` until AWS publishes a new revision.

### 8.3 Flash card (spec 7.2)
```yaml
id: saa-card-0001
deck: SAA-C03/d1/AWS KMS
type: basic              # basic | cloze | scenario
front: "..."
back: "..."
hint: null
services: [AWS KMS]
sources: ["https://docs.aws.amazon.com/..."]
compares: []             # confusable group ids (section 7.1), optional
status: draft
```

---

## 9. Checklist before an item leaves draft

- [ ] Tests one CSV bullet. The `task`, `bullet` and `services` fields match the CSV.
- [ ] Stem is 40-120 words and ends in a direct question. Multi-answer items carry `(Select TWO.)` or `(Select THREE.)`, and the number matches `correct`.
- [ ] Exactly one best answer under current AWS behaviour. If two could be argued, rewrite.
- [ ] Options use real in-scope services, similar length and the same form. No all/none of the above, and no always/never.
- [ ] Current service names. No out-of-scope or do-not-recommend services. Flag-legacy services carry the `legacy` tag.
- [ ] Explanation, plus whyWrong for every wrong option, plus at least one AWS source that returns 200.
- [ ] `status: draft`. Logged in `content/CONTENT_LOG.md`.
- [ ] The near-copy check against the legacy bank has run (a local score only, D20). Verity reviews the item.

---

## 10. Sources checked for this guide (2026-12-10)

- https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/solutions-architect-associate-03.html
- https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/saa-technologies-concepts.md
- https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-associate-03/saa-service-mentions.md
- https://aws.amazon.com/certification/policies/general-information/
- https://aws.amazon.com/certification/certified-solutions-architect-associate/
- https://d1.awsstatic.com/training-and-certification/docs-sa-assoc/AWS-Certified-Solutions-Architect-Associate_Sample-Questions.pdf
