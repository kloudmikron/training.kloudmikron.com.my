# 0019 Scenario-first flash cards

Date: 2026-12-12 · Status: accepted (owner rule)

## Context
The owner flagged the card "Amazon RDS Proxy can reduce failover times ... by up to 66%". SAA-C03 is a solutions architect exam: its items describe a client's situation and ask for the solution that fits (the official exam guide frames every task as "design" or "determine" for given requirements). An audit on 2026-12-12 found 20 of 273 published cards were `scenario`. The rest (182 `basic`, 71 `cloze`) were fact recall, and 44 of them asked for a number.

## Decision
- Cards are scenario-first. The front gives a client's need, constraint or pain point. The back gives the fitting solution and the deciding reason.
- No figure-recall cards. A number appears only on the back, and only when it decides the fit.
- `basic` is used only for a deciding difference between confusable choices, asked as a choice. `cloze` blanks only a service or feature name inside a scenario sentence.
- Scenario cards keep `alternatives`, ordered simplest to most complex (decision 0018).

## Consequences
- The existing card bank is rewritten in batches. A rewritten card replaces the old one only after it has been verified, so the live deck never shrinks or shows unverified content.
- Card IDs and FSRS review history are kept: a rewrite edits the card in place.
