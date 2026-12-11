/**
 * Exam simulator API (spec §4, plan D5 and D17, decision 0014), mounted at /api/exams.
 * The server holds the deadline (`ends_at`) and the answers. Correct answers, explanations
 * and sources leave the server only in the results of a submitted attempt.
 */
import { Hono, type Context } from "hono";
import { z } from "zod";
import { requireUser } from "./auth.ts";
import { forUser } from "./db.ts";
import type { AppEnv } from "./env.ts";
import {
  type BundleQuestion,
  cryptoRand,
  estimatedScaled,
  examByCode,
  isCorrect,
  optionOrder,
  pickQuestions,
  type QuestionExam,
  questionBundle,
  questionById,
  quota,
  type Rand,
} from "./questions.ts";

export const DRILL_MIN = 10;
export const DRILL_MAX = 30;
/** Longest time one answer save may add to a question (stops a stuck tab inflating stats). */
const MAX_TIME_STEP_MS = 10 * 60_000;
const HISTORY_LIMIT = 20;

type Scoped = ReturnType<typeof forUser>;

export type AttemptRow = {
  id: string;
  exam: string;
  mode: "full" | "drill";
  domain: string | null;
  status: "active" | "submitted" | "abandoned";
  question_ids: string;
  option_orders: string;
  started_at: number;
  ends_at: number | null;
  submitted_at: number | null;
  auto_submitted: number;
  correct: number | null;
  total: number;
  scaled: number | null;
  results: string | null;
};
type AnswerRow = { question_id: string; selected: string; flagged: number; time_ms: number };

/** What is stored at submit, so a later content change never changes a past score. */
type StoredResults = {
  items: { id: string; domain: string; selected: string[]; correct: boolean; flagged: boolean; timeMs: number }[];
};

/** Injected by tests: a fixed clock and seeded randomness. */
export const engine = { now: () => Date.now(), rand: cryptoRand as Rand };

const scoped = (c: Context<AppEnv>) => forUser(c.env.DB, c.get("user")!.id);
const ATTEMPT_COLUMNS =
  "id, exam, mode, domain, status, question_ids, option_orders, started_at, ends_at, submitted_at, auto_submitted, correct, total, scaled, results";

const choose = (q: BundleQuestion) => q.correct.length;
const expired = (a: AttemptRow, now: number) => a.status === "active" && a.ends_at !== null && now >= a.ends_at;

async function answersOf(db: Scoped, attemptId: string): Promise<Map<string, AnswerRow>> {
  const rows = await db.prepare("SELECT question_id, selected, flagged, time_ms FROM exam_answers WHERE user_id = ?1 AND attempt_id = ?2", attemptId).all<AnswerRow>();
  return new Map(rows.results.map((r) => [r.question_id, r]));
}

async function attemptOf(db: Scoped, id: string): Promise<AttemptRow | null> {
  return db.prepare(`SELECT ${ATTEMPT_COLUMNS} FROM exam_attempts WHERE user_id = ?1 AND id = ?2`, id).first<AttemptRow>();
}

/**
 * Scores and closes an active attempt. An auto-submit is stamped at the deadline, not at the
 * moment it was noticed. The UPDATE only matches an active row, so two requests can't both submit.
 */
export async function finalize(db: Scoped, a: AttemptRow, auto: boolean, now: number): Promise<AttemptRow> {
  const exam = examByCode.get(a.exam);
  const answers = await answersOf(db, a.id);
  const ids = JSON.parse(a.question_ids) as string[];
  const items: StoredResults["items"] = ids.map((id) => {
    const q = questionById.get(id);
    const ans = answers.get(id);
    const selected = ans ? (JSON.parse(ans.selected) as string[]) : [];
    return { id, domain: q?.domain ?? "", selected, correct: q ? isCorrect(q, selected) : false, flagged: !!ans?.flagged, timeMs: ans?.time_ms ?? 0 };
  });
  const correct = items.filter((i) => i.correct).length;
  const scaled = exam ? estimatedScaled(exam, correct, ids.length) : null;
  const submittedAt = auto && a.ends_at !== null ? a.ends_at : now;
  await db
    .prepare(
      "UPDATE exam_attempts SET status = 'submitted', submitted_at = ?3, auto_submitted = ?4, correct = ?5, scaled = ?6, results = ?7 WHERE user_id = ?1 AND id = ?2 AND status = 'active'",
      a.id,
      submittedAt,
      auto ? 1 : 0,
      correct,
      scaled,
      JSON.stringify({ items } satisfies StoredResults),
    )
    .run();
  return (await attemptOf(db, a.id))!;
}

/** Closes this user's attempts whose time ran out. Called before reading attempts. */
async function closeExpired(db: Scoped, now: number) {
  const rows = await db
    .prepare(`SELECT ${ATTEMPT_COLUMNS} FROM exam_attempts WHERE user_id = ?1 AND status = 'active' AND ends_at IS NOT NULL AND ends_at <= ?2`, now)
    .all<AttemptRow>();
  for (const a of rows.results) await finalize(db, a, true, now);
}

/** Cron sweep (wrangler triggers): auto-submits attempts across all users whose time ran out. */
export async function sweepExpired(dbRaw: D1Database, now: number, limit = 100): Promise<number> {
  // System job: reads across users on purpose, then scores each attempt through its owner's scope.
  const due = await dbRaw
    .prepare("SELECT user_id, id FROM exam_attempts WHERE status = 'active' AND ends_at IS NOT NULL AND ends_at <= ?1 LIMIT ?2")
    .bind(now, limit)
    .all<{ user_id: string; id: string }>();
  for (const r of due.results) {
    const db = forUser(dbRaw, r.user_id);
    const a = await attemptOf(db, r.id);
    if (a && a.status === "active") await finalize(db, a, true, now);
  }
  return due.results.length;
}

function examInfo(e: QuestionExam) {
  const pool = questionBundle.questions.filter((q) => q.exam === e.code);
  return {
    code: e.code,
    name: e.name,
    questionCount: e.questionCount,
    durationMinutes: e.durationMinutes,
    passingScaledScore: e.passingScaledScore,
    scaleMin: e.scaleMin,
    scaleMax: e.scaleMax,
    available: pool.length,
    domains: e.domains.map((d) => ({ id: d.id, name: d.name, weight: d.weight, available: pool.filter((q) => q.domain === d.id).length })),
  };
}

function summary(a: AttemptRow, answered?: number) {
  const exam = examByCode.get(a.exam);
  return {
    id: a.id,
    exam: a.exam,
    examName: exam?.name ?? a.exam,
    mode: a.mode,
    domain: a.domain,
    domainName: exam?.domains.find((d) => d.id === a.domain)?.name ?? null,
    status: a.status,
    startedAt: a.started_at,
    endsAt: a.ends_at,
    submittedAt: a.submitted_at,
    total: a.total,
    ...(answered !== undefined ? { answered } : {}),
    ...(a.status === "submitted"
      ? { correct: a.correct, scaled: a.scaled, passed: a.mode === "full" && exam && a.scaled !== null ? a.scaled >= exam.passingScaledScore : null }
      : {}),
  };
}

/** The in-progress view: questions and options in attempt order, no answers or explanations. */
function activeView(a: AttemptRow, answers: Map<string, AnswerRow>, now: number) {
  const ids = JSON.parse(a.question_ids) as string[];
  const orders = JSON.parse(a.option_orders) as Record<string, string[]>;
  return {
    ...summary(a),
    now,
    questions: ids.map((id, i) => {
      const q = questionById.get(id);
      const text = new Map(q?.options.map((o) => [o.id, o.text]));
      return {
        id,
        position: i + 1,
        type: q?.type ?? "single",
        choose: q ? choose(q) : 1,
        stem: q?.stem ?? "",
        options: (orders[id] ?? []).map((oid) => ({ id: oid, text: text.get(oid) ?? "" })),
      };
    }),
    answers: Object.fromEntries([...answers].map(([id, r]) => [id, { selected: JSON.parse(r.selected) as string[], flagged: !!r.flagged }])),
  };
}

/** The results view of a submitted attempt (spec §4.5), including the full review. */
function resultsView(a: AttemptRow) {
  const exam = examByCode.get(a.exam);
  const stored = JSON.parse(a.results ?? '{"items":[]}') as StoredResults;
  const orders = JSON.parse(a.option_orders) as Record<string, string[]>;
  const domains = (exam?.domains ?? [])
    .map((d) => {
      const mine = stored.items.filter((i) => i.domain === d.id);
      return { id: d.id, name: d.name, correct: mine.filter((i) => i.correct).length, total: mine.length };
    })
    .filter((d) => d.total > 0);
  const pct = (d: { correct: number; total: number }) => d.correct / d.total;
  const lowest = domains.length > 1 ? Math.min(...domains.map(pct)) : null;
  return {
    ...summary(a),
    autoSubmitted: !!a.auto_submitted,
    timeMs: (a.submitted_at ?? a.started_at) - a.started_at,
    percent: a.total ? Math.round(((a.correct ?? 0) * 100) / a.total) : 0,
    passingScaledScore: exam?.passingScaledScore ?? null,
    scaleMin: exam?.scaleMin ?? null,
    scaleMax: exam?.scaleMax ?? null,
    domains,
    weakest: lowest === null ? [] : domains.filter((d) => pct(d) === lowest && pct(d) < 1).map((d) => d.id),
    items: stored.items.map((item, i) => {
      const q = questionById.get(item.id);
      const text = new Map(q?.options.map((o) => [o.id, o.text]));
      return {
        position: i + 1,
        id: item.id,
        domain: item.domain,
        selected: item.selected,
        isCorrect: item.correct,
        flagged: item.flagged,
        timeMs: item.timeMs,
        // A question retired after this attempt keeps its score but has no review text.
        retired: !q,
        type: q?.type ?? "single",
        stem: q?.stem ?? null,
        options: (orders[item.id] ?? []).map((oid) => ({ id: oid, text: text.get(oid) ?? "" })),
        correct: q?.correct ?? [],
        explanation: q?.explanation ?? null,
        whyWrong: q?.whyWrong ?? {},
        sources: q?.sources ?? [],
      };
    }),
  };
}

const startBody = z
  .object({
    exam: z.string(),
    mode: z.enum(["full", "drill"]),
    domain: z.string().optional(),
    count: z.number().int().min(DRILL_MIN).max(DRILL_MAX).optional(),
    timed: z.boolean().optional(),
    replace: z.boolean().optional(),
  })
  .strict();
const answerBody = z
  .object({
    selected: z.array(z.string().regex(/^[a-z]$/)).max(6).optional(),
    flagged: z.boolean().optional(),
    timeMs: z.number().int().min(0).optional(),
  })
  .strict();

export const examRoutes = new Hono<AppEnv>()
  .use("*", requireUser)
  .get("/", async (c) => {
    const db = scoped(c);
    const now = engine.now();
    await closeExpired(db, now);
    const active = await db
      .prepare(
        `SELECT ${ATTEMPT_COLUMNS}, (SELECT COUNT(*) FROM exam_answers x WHERE x.user_id = exam_attempts.user_id AND x.attempt_id = exam_attempts.id AND x.selected != '[]') AS answered
         FROM exam_attempts WHERE user_id = ?1 AND status = 'active' ORDER BY started_at DESC`,
      )
      .all<AttemptRow & { answered: number }>();
    const history = await db
      .prepare(`SELECT ${ATTEMPT_COLUMNS} FROM exam_attempts WHERE user_id = ?1 AND status = 'submitted' ORDER BY submitted_at DESC LIMIT ?2`, HISTORY_LIMIT)
      .all<AttemptRow>();
    return c.json({
      now,
      exams: questionBundle.exams.map(examInfo),
      active: active.results.map((a) => summary(a, a.answered)),
      history: history.results.map((a) => summary(a)),
    });
  })
  .post("/attempts", async (c) => {
    const parsed = startBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "bad_request" }, 400);
    const { mode, domain, replace } = parsed.data;
    const exam = examByCode.get(parsed.data.exam);
    if (!exam) return c.json({ error: "unknown_exam" }, 404);
    if (mode === "drill" && !exam.domains.some((d) => d.id === domain)) return c.json({ error: "unknown_domain" }, 400);
    if (mode === "full" && (domain !== undefined || parsed.data.count !== undefined || parsed.data.timed !== undefined)) return c.json({ error: "bad_request" }, 400);

    const db = scoped(c);
    const now = engine.now();
    await closeExpired(db, now);
    const current = await db.prepare(`SELECT ${ATTEMPT_COLUMNS} FROM exam_attempts WHERE user_id = ?1 AND exam = ?2 AND mode = ?3 AND status = 'active'`, exam.code, mode).first<AttemptRow>();
    if (current && !replace) return c.json({ error: "active_attempt", attempt: summary(current) }, 409);

    const count = mode === "full" ? exam.questionCount : (parsed.data.count ?? 20);
    const need = mode === "full" ? quota(exam.domains, count) : new Map([[domain!, count]]);
    const pool = questionBundle.questions.filter((q) => q.exam === exam.code);
    const seenRows = await db.prepare("SELECT question_ids FROM exam_attempts WHERE user_id = ?1 AND exam = ?2 AND status != 'active'", exam.code).all<{ question_ids: string }>();
    const seen = new Set(seenRows.results.flatMap((r) => JSON.parse(r.question_ids) as string[]));
    const ids = pickQuestions(pool, need, seen, engine.rand);
    if (!ids) return c.json({ error: "not_enough_questions" }, 409);

    const orders = Object.fromEntries(ids.map((id) => [id, optionOrder(questionById.get(id)!, engine.rand)]));
    const timed = mode === "full" || parsed.data.timed !== false;
    const endsAt = timed ? now + Math.round((exam.durationMinutes * 60_000 * count) / exam.questionCount) : null;
    const id = crypto.randomUUID();
    const insert = db.prepare(
      "INSERT INTO exam_attempts (user_id, id, exam, mode, domain, question_ids, option_orders, started_at, ends_at, total) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
      id,
      exam.code,
      mode,
      mode === "drill" ? domain! : null,
      JSON.stringify(ids),
      JSON.stringify(orders),
      now,
      endsAt,
      ids.length,
    );
    if (current) {
      // Replacing: abandon the old attempt and start the new one in one transaction.
      const abandon = db.prepare("UPDATE exam_attempts SET status = 'abandoned', submitted_at = ?3 WHERE user_id = ?1 AND id = ?2 AND status = 'active'", current.id, now);
      await c.env.DB.batch([abandon, insert]);
    } else {
      await insert.run();
    }
    const a = (await attemptOf(db, id))!;
    return c.json({ attempt: activeView(a, new Map(), now) });
  })
  .get("/attempts/:id", async (c) => {
    const db = scoped(c);
    const now = engine.now();
    let a = await attemptOf(db, c.req.param("id"));
    if (!a) return c.json({ error: "not_found" }, 404);
    if (expired(a, now)) a = await finalize(db, a, true, now);
    if (a.status === "active") return c.json({ attempt: activeView(a, await answersOf(db, a.id), now) });
    if (a.status === "abandoned") return c.json({ attempt: summary(a) });
    return c.json({ attempt: resultsView(a) });
  })
  .put("/attempts/:id/answers/:qid", async (c) => {
    const parsed = answerBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "bad_request" }, 400);
    const db = scoped(c);
    const now = engine.now();
    const a = await attemptOf(db, c.req.param("id"));
    if (!a) return c.json({ error: "not_found" }, 404);
    if (expired(a, now)) {
      await finalize(db, a, true, now);
      return c.json({ error: "time_up" }, 409);
    }
    if (a.status !== "active") return c.json({ error: "not_active" }, 409);
    const qid = c.req.param("qid");
    if (!(JSON.parse(a.question_ids) as string[]).includes(qid)) return c.json({ error: "not_in_attempt" }, 404);
    const q = questionById.get(qid)!;
    const { selected, flagged, timeMs } = parsed.data;
    if (selected) {
      const valid = new Set(q.options.map((o) => o.id));
      if (new Set(selected).size !== selected.length || selected.some((s) => !valid.has(s))) return c.json({ error: "bad_option" }, 400);
      if (selected.length > choose(q)) return c.json({ error: "too_many", choose: choose(q) }, 400);
    }
    const step = Math.min(timeMs ?? 0, MAX_TIME_STEP_MS);
    await db
      .prepare(
        `INSERT INTO exam_answers (user_id, attempt_id, question_id, selected, flagged, time_ms, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT (user_id, attempt_id, question_id) DO UPDATE SET
           selected = CASE WHEN ?8 THEN excluded.selected ELSE selected END,
           flagged = CASE WHEN ?9 THEN excluded.flagged ELSE flagged END,
           time_ms = time_ms + excluded.time_ms,
           updated_at = excluded.updated_at
         WHERE user_id = ?1`,
        a.id,
        qid,
        JSON.stringify(selected ?? []),
        flagged ? 1 : 0,
        step,
        now,
        selected !== undefined ? 1 : 0,
        flagged !== undefined ? 1 : 0,
      )
      .run();
    return c.json({ ok: true, now });
  })
  .post("/attempts/:id/submit", async (c) => {
    const db = scoped(c);
    const now = engine.now();
    let a = await attemptOf(db, c.req.param("id"));
    if (!a) return c.json({ error: "not_found" }, 404);
    if (a.status === "abandoned") return c.json({ error: "not_active" }, 409);
    if (a.status === "active") a = await finalize(db, a, expired(a, now), now);
    return c.json({ attempt: resultsView(a) });
  });
