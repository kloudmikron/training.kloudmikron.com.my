# 0002: Defaults for content-pipeline risks

Date: 2026-12-10. Decided by Bryan. The owner can override any of these.

1. **Near-copy limits.** Batch B (rebuilt focus items) gets a manual structure review when an item scores 0.25 or higher against the dump. If it's still close, it's dropped and written fresh.
2. **Verification bottleneck.** Drafts go to Verity in groups of 10–15 as soon as they pass `content:check`. If verification falls more than one batch behind writing, a second verifier is added.
3. **Broken source links.** A weekly link check. Items with broken links go on a fix list; any still broken after 2 weeks go back to `draft`.
4. **Estimated score.** Results show the raw percentage most prominently. The "Estimated scaled score" is shown smaller, with its explanation always visible.
5. **Failed batches.** On return, a batch runs through `content:check` and the near-copy check. Only failed items go back to Quill. An item that fails twice is written by Bryan.
