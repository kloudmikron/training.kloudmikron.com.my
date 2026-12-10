# 0005 · Raw D1 SQL migrations, no Drizzle for now

- Date: 2026-12-10 · Status: accepted
- Context: the plan named Drizzle. At install, `drizzle-kit` pulled in packages with open `npm audit` findings, and Phase 0 has five small tables.
- Decision: plain SQL in `migrations/NNNN_name.sql`, applied with `wrangler d1 migrations apply`. All per-user queries go through `forUser(db, userId)` (`src/worker/db.ts`), which refuses SQL without `user_id = ?1` and always binds the signed-in user as `?1`.
- Revisit: when the schema grows (Phase 2 attempts/answers), re-check Drizzle's audit status; switching is cheap because the SQL is already in migrations.
