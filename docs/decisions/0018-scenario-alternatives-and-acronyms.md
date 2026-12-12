# 0018 · Scenario cards list alternatives; acronyms are spelled out

Date: 2026-12-12 · Status: accepted (owner request)

## Context
The owner pointed out that a scenario card ("configurable scripts on a schedule to monitor endpoints → CloudWatch Synthetics canaries") ignored other valid ways, such as EventBridge with Lambda. They also asked that acronyms like RPO and RTO always show their full meaning, to make them easier to remember.

## Decision
- Cards gain an optional `alternatives` list (scenario cards only): other workable ways, ordered from simplest to most complex, each with a one-line trade-off and its own AWS source. `back` stays the best fit for the need as stated.
- The study screen shows them on the answer side under "Other ways, simplest first", each with its source link. Card text still shrinks to fit (decision 0017).
- content:check warns for each published scenario card with no alternatives (an error under `--launch`), and link-checks alternative sources.
- Acronyms are written as full form plus acronym, full form first. Cloze blanks hide both together.

## Follow-up
The other 19 published scenario cards get alternatives, and the bank gets an acronym pass, by the content author and verifier.
