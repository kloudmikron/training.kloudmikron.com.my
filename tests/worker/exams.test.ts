import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { engine, sweepExpired } from "../../src/worker/exams.ts";
import { examByCode, questionById } from "../../src/worker/questions.ts";
import { startHarness } from "./harness.ts";

let h: Awaited<ReturnType<typeof startHarness>>;
beforeAll(async () => {
  h = await startHarness();
}, 60_000);
afterAll(async () => h?.dispose());

const realNow = engine.now;
const T0 = Date.UTC(2026, 11, 11, 8, 0, 0);
let clock = T0;
afterEach(() => {
  engine.now = realNow;
});
const at = (ms: number) => {
  clock = ms;
  engine.now = () => clock;
};

const EXAM = "SAA-C03";
const exam = examByCode.get(EXAM)!;
const MIN = 60_000;

type Attempt = { id: string; questions: { id: string; choose: number; options: { id: string }[] }[]; endsAt: number | null };
async function start(cookie: string, body: Record<string, unknown> = { exam: EXAM, mode: "full" }) {
  const r = await h.call("/api/exams/attempts", { body, cookie });
  return r;
}
const answer = (cookie: string, a: string, q: string, body: Record<string, unknown>) =>
  h.call(`/api/exams/attempts/${a}/answers/${q}`, { method: "PUT", body, cookie });
const correctOf = (qid: string) => questionById.get(qid)!.correct;
const wrongOf = (qid: string) => {
  const q = questionById.get(qid)!;
  return [q.options.find((o) => !q.correct.includes(o.id))!.id];
};

describe("exam API", () => {
  it("needs a session", async () => {
    expect((await h.call("/api/exams")).status).toBe(401);
    expect((await h.call("/api/exams/attempts", { body: { exam: EXAM, mode: "full" } })).status).toBe(401);
  });

  it("lists exams with what is available", async () => {
    const cookie = await h.signIn("exam-list@example.com");
    const r = await h.call("/api/exams", { cookie });
    expect(r.status).toBe(200);
    const saa = r.json.exams.find((e: { code: string }) => e.code === EXAM);
    expect(saa).toMatchObject({ questionCount: 65, durationMinutes: 130, passingScaledScore: 720 });
    expect(saa.domains.map((d: { id: string }) => d.id)).toEqual(["d1", "d2", "d3", "d4"]);
    expect(r.json.active).toEqual([]);
  });

  it("starts a full exam by domain weight with a server deadline and no answers in the payload", async () => {
    at(T0);
    const cookie = await h.signIn("exam-start@example.com");
    const r = await start(cookie);
    expect(r.status).toBe(200);
    const a = r.json.attempt as Attempt;
    expect(a.questions).toHaveLength(65);
    expect(new Set(a.questions.map((q) => q.id)).size).toBe(65);
    expect(a.endsAt).toBe(clock + 130 * MIN);
    const byDomain: Record<string, number> = {};
    for (const q of a.questions) byDomain[questionById.get(q.id)!.domain] = (byDomain[questionById.get(q.id)!.domain] ?? 0) + 1;
    expect(byDomain).toEqual({ d1: 19, d2: 17, d3: 16, d4: 13 });
    const text = JSON.stringify(r.json);
    expect(text).not.toMatch(/"correct"|"explanation"|"whyWrong"|"sources"/);
    // Options are the question's own, possibly reordered.
    for (const q of a.questions) expect(q.options.map((o) => o.id).sort()).toEqual(questionById.get(q.id)!.options.map((o) => o.id).sort());
  });

  it("allows one active attempt per exam and mode, and replaces on request", async () => {
    at(T0);
    const cookie = await h.signIn("exam-one@example.com");
    const first = (await start(cookie)).json.attempt as Attempt;
    const again = await start(cookie);
    expect(again.status).toBe(409);
    expect(again.json).toMatchObject({ error: "active_attempt", attempt: { id: first.id } });
    const replaced = await start(cookie, { exam: EXAM, mode: "full", replace: true });
    expect(replaced.status).toBe(200);
    expect((await h.call(`/api/exams/attempts/${first.id}`, { cookie })).json.attempt.status).toBe("abandoned");
    const list = await h.call("/api/exams", { cookie });
    expect(list.json.active.map((x: { id: string }) => x.id)).toEqual([replaced.json.attempt.id]);
  });

  it("autosaves answers and flags, and resumes them", async () => {
    at(T0);
    const cookie = await h.signIn("exam-save@example.com");
    const a = (await start(cookie)).json.attempt as Attempt;
    const [q1, q2] = a.questions;
    expect((await answer(cookie, a.id, q1!.id, { selected: [q1!.options[0]!.id], timeMs: 30_000 })).status).toBe(200);
    expect((await answer(cookie, a.id, q1!.id, { flagged: true, timeMs: 5_000 })).status).toBe(200);
    expect((await answer(cookie, a.id, q2!.id, { flagged: true })).status).toBe(200);
    const r = await h.call(`/api/exams/attempts/${a.id}`, { cookie });
    expect(r.json.attempt.answers[q1!.id]).toEqual({ selected: [q1!.options[0]!.id], flagged: true });
    expect(r.json.attempt.answers[q2!.id]).toEqual({ selected: [], flagged: true });
    expect(r.json.attempt.questions.map((q: { id: string }) => q.id)).toEqual(a.questions.map((q) => q.id));
    expect(JSON.stringify(r.json)).not.toMatch(/"explanation"/);
    const list = await h.call("/api/exams", { cookie });
    expect(list.json.active[0].answered).toBe(1);
  });

  it("validates answers", async () => {
    at(T0);
    const cookie = await h.signIn("exam-validate@example.com");
    const a = (await start(cookie)).json.attempt as Attempt;
    const q = a.questions[0]!;
    expect((await answer(cookie, a.id, q.id, { selected: ["z"] })).status).toBe(400);
    expect((await answer(cookie, a.id, q.id, { selected: ["a", "a"] })).status).toBe(400);
    const tooMany = q.options.slice(0, q.choose + 1).map((o) => o.id);
    expect((await answer(cookie, a.id, q.id, { selected: tooMany })).json.error).toBe("too_many");
    const outside = [...questionById.keys()].find((id) => !a.questions.some((x) => x.id === id))!;
    expect((await answer(cookie, a.id, outside, { selected: ["a"] })).status).toBe(404);
    expect((await answer(cookie, a.id, q.id, { selected: ["a"], extra: 1 })).status).toBe(400);
  });

  it("scores all-or-nothing and returns the full review only after submit", async () => {
    at(T0);
    const cookie = await h.signIn("exam-score@example.com");
    const a = (await start(cookie)).json.attempt as Attempt;
    const right = a.questions.slice(0, 40);
    const wrong = a.questions.slice(40, 50);
    for (const q of right) await answer(cookie, a.id, q.id, { selected: correctOf(q.id), timeMs: 60_000 });
    for (const q of wrong) await answer(cookie, a.id, q.id, { selected: wrongOf(q.id) });
    // A multi question with only part of the answer counts as wrong.
    at(T0 + 90 * MIN);
    const r = await h.call(`/api/exams/attempts/${a.id}/submit`, { body: {}, cookie });
    expect(r.status).toBe(200);
    const res = r.json.attempt;
    expect(res).toMatchObject({ status: "submitted", correct: 40, total: 65, autoSubmitted: false, timeMs: 90 * MIN, percent: 62 });
    expect(res.scaled).toBe(Math.round(100 + (900 * 40) / 65));
    expect(res.passed).toBe(res.scaled >= 720);
    expect(res.domains.reduce((s: number, d: { total: number }) => s + d.total, 0)).toBe(65);
    expect(res.weakest.length).toBeGreaterThan(0);
    const item = res.items[0];
    expect(item).toMatchObject({ isCorrect: true, timeMs: 60_000, correct: correctOf(item.id) });
    expect(item.explanation.length).toBeGreaterThan(20);
    expect(item.sources.length).toBeGreaterThan(0);
    expect(res.items[64]).toMatchObject({ selected: [], isCorrect: false });
    // Submitting again returns the same results; answering is closed.
    expect((await h.call(`/api/exams/attempts/${a.id}/submit`, { body: {}, cookie })).json.attempt.correct).toBe(40);
    expect((await answer(cookie, a.id, a.questions[60]!.id, { selected: correctOf(a.questions[60]!.id) })).json.error).toBe("not_active");
    const list = await h.call("/api/exams", { cookie });
    expect(list.json.history[0]).toMatchObject({ id: a.id, correct: 40 });
  });

  it("rejects late answers and auto-submits at the deadline", async () => {
    at(T0);
    const cookie = await h.signIn("exam-late@example.com");
    const a = (await start(cookie)).json.attempt as Attempt;
    const q = a.questions[0]!;
    await answer(cookie, a.id, q.id, { selected: correctOf(q.id) });
    at(a.endsAt! + 1);
    expect((await answer(cookie, a.id, a.questions[1]!.id, { selected: correctOf(a.questions[1]!.id) })).json.error).toBe("time_up");
    const r = await h.call(`/api/exams/attempts/${a.id}`, { cookie });
    expect(r.json.attempt).toMatchObject({ status: "submitted", autoSubmitted: true, correct: 1, submittedAt: a.endsAt, timeMs: 130 * MIN });
  });

  it("the cron sweep auto-submits expired attempts", async () => {
    at(T0);
    const cookie = await h.signIn("exam-sweep@example.com");
    const a = (await start(cookie)).json.attempt as Attempt;
    const row = () => h.db.prepare("SELECT status, auto_submitted, submitted_at FROM exam_attempts WHERE id = ?1").bind(a.id).first<{ status: string; auto_submitted: number; submitted_at: number | null }>();
    await sweepExpired(h.db, a.endsAt! - 1);
    expect((await row())!.status).toBe("active");
    expect(await sweepExpired(h.db, a.endsAt!)).toBeGreaterThanOrEqual(1);
    expect(await row()).toEqual({ status: "submitted", auto_submitted: 1, submitted_at: a.endsAt });
  });

  it("drills one domain, timed at 2 minutes per question or untimed", async () => {
    at(T0);
    const cookie = await h.signIn("exam-drill@example.com");
    const r = await start(cookie, { exam: EXAM, mode: "drill", domain: "d2", count: 10 });
    expect(r.status).toBe(200);
    const a = r.json.attempt as Attempt;
    expect(a.questions).toHaveLength(10);
    expect(a.questions.every((q) => questionById.get(q.id)!.domain === "d2")).toBe(true);
    expect(a.endsAt).toBe(clock + 20 * MIN);
    // A drill and a full exam can run side by side.
    expect((await start(cookie)).status).toBe(200);
    const sub = await h.call(`/api/exams/attempts/${a.id}/submit`, { body: {}, cookie });
    expect(sub.json.attempt).toMatchObject({ mode: "drill", passed: null, total: 10 });
    const untimed = await start(cookie, { exam: EXAM, mode: "drill", domain: "d1", count: 10, timed: false });
    expect(untimed.json.attempt.endsAt).toBeNull();
    for (const bad of [{ domain: "d9" }, { domain: "d1", count: 5 }, { domain: "d1", count: 31 }]) expect((await start(cookie, { exam: EXAM, mode: "drill", ...bad })).status).toBe(400);
    expect((await start(cookie, { exam: "nope", mode: "full" })).status).toBe(404);
  });

  it("serves unseen questions first", async () => {
    at(T0);
    const cookie = await h.signIn("exam-unseen@example.com");
    const pool = [...questionById.values()].filter((q) => q.domain === "d4").length;
    const seen = new Set<string>();
    let fresh = 0;
    for (let i = 0; i < 3; i++) {
      const a = (await start(cookie, { exam: EXAM, mode: "drill", domain: "d4", count: 10 })).json.attempt as Attempt;
      for (const q of a.questions) if (!seen.has(q.id)) fresh++;
      a.questions.forEach((q) => seen.add(q.id));
      await h.call(`/api/exams/attempts/${a.id}/submit`, { body: {}, cookie });
    }
    expect(fresh).toBe(Math.min(30, pool));
  });

  it("keeps attempts private to their owner", async () => {
    at(T0);
    const ca = await h.signIn("exam-owner-a@example.com");
    const cb = await h.signIn("exam-owner-b@example.com");
    const a = (await start(ca)).json.attempt as Attempt;
    const q = a.questions[0]!;
    expect((await h.call(`/api/exams/attempts/${a.id}`, { cookie: cb })).status).toBe(404);
    expect((await answer(cb, a.id, q.id, { selected: ["a"] })).status).toBe(404);
    expect((await h.call(`/api/exams/attempts/${a.id}/submit`, { body: {}, cookie: cb })).status).toBe(404);
    expect((await h.call("/api/exams", { cookie: cb })).json.active).toEqual([]);
    expect((await h.call(`/api/exams/attempts/${a.id}`, { cookie: ca })).json.attempt.status).toBe("active");
  });

  it("exports and deletes exam data with the account", async () => {
    at(T0);
    const cookie = await h.signIn("exam-account@example.com");
    const a = (await start(cookie)).json.attempt as Attempt;
    await answer(cookie, a.id, a.questions[0]!.id, { selected: ["a"], flagged: true });
    const exp = await h.call("/api/me/export", { cookie });
    expect(exp.json.exams[0]).toMatchObject({ attemptId: a.id, status: "active", total: 65 });
    expect(exp.json.exams[0].answers[0]).toMatchObject({ questionId: a.questions[0]!.id, flagged: true });
    expect((await h.call("/api/me", { method: "DELETE", body: {}, cookie })).status).toBe(200);
    const left = await h.db.prepare("SELECT (SELECT COUNT(*) FROM exam_attempts WHERE id = ?1) + (SELECT COUNT(*) FROM exam_answers WHERE attempt_id = ?1) AS n").bind(a.id).first<{ n: number }>();
    expect(left!.n).toBe(0);
  });

  it("the exam config matches the content", () => {
    expect(exam).toMatchObject({ questionCount: 65, durationMinutes: 130, scaleMin: 100, scaleMax: 1000 });
  });
});
