import { Hono } from "hono";
import { deleteCookie } from "hono/cookie";
import { requireUser, SESSION_COOKIE } from "./auth.ts";
import { forUser } from "./db.ts";
import type { AppEnv } from "./env.ts";

const iso = (t: number | string | null) => (t == null ? null : new Date(t).toISOString());

/**
 * Data rights promised in the privacy policy: a copy of your data, and deleting your account.
 * Mounted at /api/me, behind requireUser.
 */
export const accountRoutes = new Hono<AppEnv>()
  .use("*", requireUser)
  .get("/export", async (c) => {
    const user = c.get("user")!;
    const db = c.env.DB;
    const profile = await db
      .prepare("SELECT email, display_name, created_at, last_seen_at FROM users WHERE id = ?1")
      .bind(user.id)
      .first<{ email: string; display_name: string | null; created_at: number; last_seen_at: number }>();
    const sessions = await forUser(db, user.id)
      .prepare("SELECT created_at, expires_at FROM ba_session WHERE user_id = ?1 ORDER BY created_at")
      .all<{ created_at: string; expires_at: string }>();
    const scoped = forUser(db, user.id);
    const settings = await scoped.prepare("SELECT new_per_day, time_zone, excluded_services, updated_at FROM user_settings WHERE user_id = ?1").first<{ new_per_day: number; time_zone: string; excluded_services: string; updated_at: number }>();
    const cards = await scoped
      .prepare("SELECT card_id, due, state, stability, reps, lapses, suspended, first_reviewed_at, updated_at FROM card_states WHERE user_id = ?1 ORDER BY card_id")
      .all<{ card_id: string; due: number; state: number; stability: number; reps: number; lapses: number; suspended: number; first_reviewed_at: number | null; updated_at: number }>();
    const reviews = await scoped
      .prepare("SELECT card_id, rating, state_before, reviewed_at, elapsed_ms FROM reviews WHERE user_id = ?1 ORDER BY reviewed_at")
      .all<{ card_id: string; rating: number; state_before: number; reviewed_at: number; elapsed_ms: number | null }>();
    const session = await scoped.prepare("SELECT deck, queue, total, done, created_at, updated_at FROM card_sessions WHERE user_id = ?1").first<{ deck: string; queue: string; total: number; done: number; created_at: number; updated_at: number }>();
    const attempts = await scoped
      .prepare("SELECT id, exam, mode, domain, status, question_ids, started_at, ends_at, submitted_at, auto_submitted, correct, total, scaled FROM exam_attempts WHERE user_id = ?1 ORDER BY started_at")
      .all<{ id: string; exam: string; mode: string; domain: string | null; status: string; question_ids: string; started_at: number; ends_at: number | null; submitted_at: number | null; auto_submitted: number; correct: number | null; total: number; scaled: number | null }>();
    const answers = await scoped
      .prepare("SELECT attempt_id, question_id, selected, flagged, time_ms FROM exam_answers WHERE user_id = ?1 ORDER BY attempt_id, question_id")
      .all<{ attempt_id: string; question_id: string; selected: string; flagged: number; time_ms: number }>();
    c.header("Content-Disposition", 'attachment; filename="km-training-center-data.json"');
    return c.json({
      exportedAt: new Date().toISOString(),
      account: {
        id: user.id,
        email: profile?.email ?? user.email,
        displayName: profile?.display_name ?? null,
        createdAt: iso(profile?.created_at ?? null),
        lastSeenAt: iso(profile?.last_seen_at ?? null),
      },
      sessions: sessions.results.map((s) => ({ createdAt: iso(s.created_at), expiresAt: iso(s.expires_at) })),
      flashCards: {
        settings: settings ? { newPerDay: settings.new_per_day, timeZone: settings.time_zone, excludedServices: JSON.parse(settings.excluded_services) as string[], updatedAt: iso(settings.updated_at) } : null,
        cards: cards.results.map((r) => ({
          cardId: r.card_id,
          due: iso(r.due),
          state: r.state,
          stability: r.stability,
          reps: r.reps,
          lapses: r.lapses,
          skipped: r.suspended === 1,
          firstReviewedAt: iso(r.first_reviewed_at),
          updatedAt: iso(r.updated_at),
        })),
        reviews: reviews.results.map((r) => ({ cardId: r.card_id, rating: r.rating, stateBefore: r.state_before, reviewedAt: iso(r.reviewed_at), elapsedMs: r.elapsed_ms })),
        activeSession: session
          ? { deck: session.deck, cardsLeft: (JSON.parse(session.queue) as string[]).length, total: session.total, done: session.done, startedAt: iso(session.created_at), updatedAt: iso(session.updated_at) }
          : null,
      },
      exams: attempts.results.map((a) => ({
        attemptId: a.id,
        exam: a.exam,
        mode: a.mode,
        domain: a.domain,
        status: a.status,
        questionIds: JSON.parse(a.question_ids) as string[],
        startedAt: iso(a.started_at),
        endsAt: iso(a.ends_at),
        submittedAt: iso(a.submitted_at),
        autoSubmitted: a.auto_submitted === 1,
        correct: a.correct,
        total: a.total,
        estimatedScaledScore: a.scaled,
        answers: answers.results
          .filter((r) => r.attempt_id === a.id)
          .map((r) => ({ questionId: r.question_id, selected: JSON.parse(r.selected) as string[], flagged: r.flagged === 1, timeMs: r.time_ms })),
      })),
    });
  })
  .delete("/", async (c) => {
    const user = c.get("user")!;
    const db = c.env.DB;
    // Study data and sessions first, then any pending code for the address, then the account (one transaction).
    await db.batch([
      ...["exam_answers", "exam_attempts", "reviews", "card_states", "card_sessions", "user_settings"].map((table) => db.prepare(`DELETE FROM ${table} WHERE user_id = ?1`).bind(user.id)),
      db.prepare("DELETE FROM sessions WHERE user_id = ?1").bind(user.id),
      db.prepare("DELETE FROM ba_session WHERE user_id = ?1").bind(user.id),
      db.prepare("DELETE FROM ba_account WHERE user_id = ?1").bind(user.id),
      db.prepare("DELETE FROM login_codes WHERE email = ?1").bind(user.email),
      db.prepare("DELETE FROM ba_verification WHERE identifier = ?1").bind(`sign-in-otp-${user.email}`),
      db.prepare("DELETE FROM dev_outbox WHERE email = ?1").bind(user.email),
      db.prepare("DELETE FROM users WHERE id = ?1").bind(user.id),
    ]);
    deleteCookie(c, SESSION_COOKIE, { path: "/", secure: true });
    return c.json({ ok: true });
  });
