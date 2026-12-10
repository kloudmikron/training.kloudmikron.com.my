# 0009 — Git and GitHub enabled

Date: 2026-12-11 · Status: accepted (owner request)

## Context
Decision 0003 said no git until the owner asked. On 2026-12-11 the owner asked for a GitHub repo under a separate account, kept apart from their main GitHub login.

## Decision
- Private repo `zaman-kloudmikron/training.kloudmikron.com.my`, default branch `main`.
- Commits use that account's noreply address (set in the local repo config only).
- Git credentials come only from a separate gh CLI config (`GH_CONFIG_DIR`), set as this repo's local credential helper; the machine's main GitHub login is not used.
- `.gitignore` keeps out `aws-cert-trainer/`, `.env*`, `.dev.vars*`, `.local/`, `.wrangler/`, `node_modules/`, `dist/`, logs and test reports.

## Consequences
This supersedes the "no git" line in 0003. Force pushes still need the owner's go-ahead.
