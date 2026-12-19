import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bundle } from "../../src/worker/cards.ts";
import { startHarness } from "./harness.ts";

let h: Awaited<ReturnType<typeof startHarness>>;
beforeAll(async () => {
  h = await startHarness();
}, 60_000);
afterAll(async () => h?.dispose());

const DAY = 86_400_000;
const total = bundle.cards.filter((c) => c.exam === "SAA-C03").length;
const userId = async (email: string) => (await h.db.prepare("SELECT id FROM users WHERE email = ?1").bind(email).first<{ id: string }>())!.id;

async function start(cookie: string, deck = "SAA-C03") {
  const r = await h.call("/api/cards/session", { body: { deck }, cookie });
  expect(r.status).toBe(200);
  return r.json.session;
}
async function rate(cookie: string, session: { id: string; current: { card: { id: string } } }, rating: number) {
  return h.call("/api/cards/review", { body: { sessionId: session.id, cardId: session.current.card.id, rating }, cookie });
}

describe("flash cards", () => {
  it("needs a session", async () => {
    expect((await h.call("/api/cards/overview")).status).toBe(401);
    expect((await h.call("/api/cards/session", { body: { deck: "SAA-C03" } })).status).toBe(401);
  });

  it("a new user sees every published card as new and nothing due", async () => {
    const cookie = await h.signIn("cards-new@example.com");
    const o = (await h.call("/api/cards/overview?tz=Asia/Kuala_Lumpur", { cookie })).json;
    expect(o.settings).toEqual({ newPerDay: 20, timeZone: "Asia/Kuala_Lumpur", excludedServices: [] });
    expect(o.exams[0].all).toMatchObject({ deck: "SAA-C03", total, new: total, due: 0, mastered: 0, skipped: 0 });
    expect(o.exams[0].domains.map((d: { id: string }) => d.id)).toEqual(["d1", "d2", "d3", "d4"]);
    expect(o.exams[0].domains.reduce((n: number, d: { total: number }) => n + d.total, 0)).toBe(total);
    expect(o.today).toMatchObject({ due: 0, newLeft: 20, reviewed: 0, streak: 0, retention: null });
    expect(o.session).toBeNull();
  });

  it("starts a session with up to 20 new cards and shows interval previews", async () => {
    const cookie = await h.signIn("cards-start@example.com");
    const s = await start(cookie);
    expect(s.total).toBe(20);
    expect(s.remaining).toBe(20);
    expect(s.current.isNew).toBe(true);
    const p = s.current.previews;
    expect(p["1"]).toBeLessThan(p["3"]);
    expect(p["3"]).toBeLessThan(p["4"]);
    expect(s.current.card).toMatchObject({ exam: "SAA-C03" });
    expect(s.current.card.sources.length).toBeGreaterThan(0);
  });

  it("Good moves on and records the review; Again brings the card back later in the session", async () => {
    const email = "cards-rate@example.com";
    const cookie = await h.signIn(email);
    let s = await start(cookie);
    const first = s.current.card.id;
    const again = await rate(cookie, s, 1);
    expect(again.status).toBe(200);
    s = again.json.session;
    expect(s.remaining).toBe(20);
    expect(s.done).toBe(0);
    expect(s.current.card.id).not.toBe(first);

    const second = s.current.card.id;
    s = (await rate(cookie, s, 4)).json.session; // Easy graduates straight to review
    expect(s.remaining).toBe(19);
    expect(s.done).toBe(1);

    const id = await userId(email);
    const rows = await h.db.prepare("SELECT card_id, rating FROM reviews WHERE user_id = ?1 ORDER BY reviewed_at").bind(id).all<{ card_id: string; rating: number }>();
    expect(rows.results).toEqual([
      { card_id: first, rating: 1 },
      { card_id: second, rating: 4 },
    ]);
    const st = await h.db.prepare("SELECT state, due FROM card_states WHERE user_id = ?1 AND card_id = ?2").bind(id, second).first<{ state: number; due: number }>();
    expect(st!.state).toBe(2);
    expect(st!.due).toBeGreaterThan(Date.now() + DAY);
    const sess = await h.db.prepare("SELECT queue FROM card_sessions WHERE user_id = ?1").bind(id).first<{ queue: string }>();
    expect(JSON.parse(sess!.queue).at(-1)).toBe(first);
  });

  it("rejects input that doesn't match the live session, and returns the latest session", async () => {
    const cookie = await h.signIn("cards-stale@example.com");
    const s = await start(cookie);
    expect((await h.call("/api/cards/review", { body: { sessionId: s.id, cardId: s.current.card.id, rating: 5 }, cookie })).status).toBe(400);
    expect((await h.call("/api/cards/session", { body: { deck: "NOPE" }, cookie })).status).toBe(400);
    expect((await h.call("/api/cards/session", { body: { deck: "SAA-C03/d9" }, cookie })).status).toBe(400);
    const wrong = await h.call("/api/cards/review", { body: { sessionId: s.id, cardId: "saa-card-9999", rating: 3 }, cookie });
    expect(wrong.status).toBe(409);
    expect(wrong.json.session.current.card.id).toBe(s.current.card.id);
  });

  it("keeps one active session per user: a new one replaces the old", async () => {
    const email = "cards-one@example.com";
    const cookie = await h.signIn(email);
    const a = await start(cookie);
    const b = await start(cookie, "SAA-C03/d1");
    expect(b.id).not.toBe(a.id);
    expect((await rate(cookie, a, 3)).status).toBe(409);
    const n = await h.db.prepare("SELECT COUNT(*) AS n FROM card_sessions WHERE user_id = ?1").bind(await userId(email)).first<{ n: number }>();
    expect(n!.n).toBe(1);
    expect((await h.call("/api/cards/session", { cookie })).json.session.id).toBe(b.id);
  });

  it("a second device continues the same session", async () => {
    const email = "cards-devices@example.com";
    const phone = await h.signIn(email);
    const laptop = await h.signIn(email);
    const s = await start(phone);
    const next = (await rate(phone, s, 4)).json.session;
    const there = (await h.call("/api/cards/session", { cookie: laptop })).json.session;
    expect(there.id).toBe(s.id);
    expect(there.current.card.id).toBe(next.current.card.id);
    // The laptop still showing the old card gets the current one back instead of a double rating.
    expect((await rate(laptop, s, 3)).json.error).toBe("session_changed");
  });

  it("domain and service decks hold only their cards", async () => {
    const cookie = await h.signIn("cards-decks@example.com");
    const d2 = await start(cookie, "SAA-C03/d2");
    expect(d2.current.card.domain).toBe("d2");
    expect(d2.total).toBe(Math.min(20, bundle.cards.filter((c) => c.domain === "d2").length));
    const s3 = await start(cookie, "SAA-C03/s/Amazon S3");
    expect(s3.current.card.services).toContain("Amazon S3");
  });

  it("due cards come first, and the daily new-card limit holds across sessions", async () => {
    const email = "cards-due@example.com";
    const cookie = await h.signIn(email);
    expect((await h.call("/api/cards/settings", { method: "PUT", body: { newPerDay: 3 }, cookie })).json.settings.newPerDay).toBe(3);
    let s = await start(cookie);
    expect(s.total).toBe(3);
    const firstCard = s.current.card.id;
    s = (await rate(cookie, s, 4)).json.session;
    await rate(cookie, s, 4);

    // Two new cards started today: one new card left.
    const o = (await h.call("/api/cards/overview", { cookie })).json;
    expect(o.today.newLeft).toBe(1);

    // Make the first card due now: it leads the next session, followed by the one new card left.
    await h.db.prepare("UPDATE card_states SET due = ?3 WHERE user_id = ?1 AND card_id = ?2").bind(await userId(email), firstCard, Date.now() - 1000).run();
    const next = await start(cookie);
    expect(next.current.card.id).toBe(firstCard);
    expect(next.current.isNew).toBe(false);
    expect(next.total).toBe(2);
  });

  it("'I know this' skips a card until it is brought back", async () => {
    const cookie = await h.signIn("cards-skip@example.com");
    const s = await start(cookie, "SAA-C03/d1");
    const skipped = s.current.card.id;
    const after = (await h.call("/api/cards/skip", { body: { sessionId: s.id, cardId: skipped }, cookie })).json.session;
    expect(after.current.card.id).not.toBe(skipped);
    expect(after.done).toBe(1);
    let o = (await h.call("/api/cards/overview", { cookie })).json;
    const d1 = o.exams[0].domains.find((d: { id: string }) => d.id === "d1");
    expect(d1.skipped).toBe(1);
    expect(d1.new).toBe(d1.total - 1);
    const fresh = await start(cookie, "SAA-C03/d1");
    expect(fresh.current.card.id).not.toBe(skipped);

    expect((await h.call("/api/cards/restore", { body: { deck: "SAA-C03/d1" }, cookie })).json.restored).toBe(1);
    o = (await h.call("/api/cards/overview", { cookie })).json;
    expect(o.exams[0].domains.find((d: { id: string }) => d.id === "d1").skipped).toBe(0);
    expect((await start(cookie, "SAA-C03/d1")).current.card.id).toBe(skipped);
  });

  it("an empty queue starts no session", async () => {
    const cookie = await h.signIn("cards-empty@example.com");
    await h.call("/api/cards/settings", { method: "PUT", body: { newPerDay: 0 }, cookie });
    const r = await h.call("/api/cards/session", { body: { deck: "SAA-C03" }, cookie });
    expect(r.json).toEqual({ session: null, nothingDue: true });
  });

  it("validates settings", async () => {
    const cookie = await h.signIn("cards-settings@example.com");
    expect((await h.call("/api/cards/settings", { method: "PUT", body: { newPerDay: 1000 }, cookie })).status).toBe(400);
    expect((await h.call("/api/cards/settings", { method: "PUT", body: { timeZone: "Mars/Olympus" }, cookie })).status).toBe(400);
    expect((await h.call("/api/cards/settings", { method: "PUT", body: { timeZone: "Europe/London" }, cookie })).json.settings.timeZone).toBe("Europe/London");
  });

  it("leaves cards of excluded services out of study and counts (decision 0025)", async () => {
    const cookie = await h.signIn("cards-exclude@example.com");
    const before = (await h.call("/api/cards/overview", { cookie })).json;
    const all = before.exams[0].all.total as number;
    const s3 = before.exams[0].services.find((s: { name: string }) => s.name === "Amazon S3");
    expect(s3.total).toBeGreaterThan(0);

    expect((await h.call("/api/cards/settings", { method: "PUT", body: { excludedServices: ["Not A Service"] }, cookie })).status).toBe(400);
    const saved = await h.call("/api/cards/settings", { method: "PUT", body: { excludedServices: ["Amazon S3", "Amazon S3"], newPerDay: 200 }, cookie });
    expect(saved.json.settings.excludedServices).toEqual(["Amazon S3"]);

    const after = (await h.call("/api/cards/overview", { cookie })).json;
    expect(after.settings.excludedServices).toEqual(["Amazon S3"]);
    expect(after.exams[0].all.total).toBe(all - s3.total);
    expect(after.exams[0].services.find((s: { name: string }) => s.name === "Amazon S3").total).toBe(s3.total); // the list still shows it

    const r = await h.call("/api/cards/session", { body: { deck: "SAA-C03" }, cookie });
    expect(r.json.session.total).toBe(Math.min(200, all - s3.total));
    let next = r.json.session;
    for (let i = 0; i < 5 && next?.current; i++) {
      expect(next.current.card.services).not.toContain("Amazon S3");
      next = (await h.call("/api/cards/review", { body: { sessionId: next.id, cardId: next.current.card.id, rating: 3 }, cookie })).json.session;
    }

    await h.call("/api/cards/settings", { method: "PUT", body: { excludedServices: [] }, cookie });
    expect((await h.call("/api/cards/overview", { cookie })).json.exams[0].all.total).toBe(all);
  });

  it("reports streak and 30-day retention from the review log", async () => {
    const email = "cards-stats@example.com";
    const cookie = await h.signIn(email);
    const id = await userId(email);
    const now = Date.now();
    const add = (daysAgo: number, rating: number, stateBefore = 2) =>
      h.db
        .prepare("INSERT INTO reviews (user_id, id, card_id, rating, state_before, reviewed_at) VALUES (?1, ?2, 'saa-card-0001', ?3, ?4, ?5)")
        .bind(id, crypto.randomUUID(), rating, stateBefore, now - daysAgo * DAY)
        .run();
    for (const [d, r] of [[0, 3], [1, 1], [2, 3], [2, 3], [5, 3]] as const) await add(d, r);
    await add(0, 1, 0); // a first look at a new card doesn't count towards retention
    const o = (await h.call("/api/cards/overview", { cookie })).json;
    expect(o.today.streak).toBe(3);
    expect(o.today.retention).toBeCloseTo(4 / 5);
    expect(o.today.retentionSample).toBe(5);
    expect(o.today.reviewed).toBe(2);
  });

  it("users never see or change each other's cards", async () => {
    const a = await h.signIn("cards-iso-a@example.com");
    const b = await h.signIn("cards-iso-b@example.com");
    const sa = await start(a);
    await rate(a, sa, 4);
    expect((await h.call("/api/cards/session", { cookie: b })).json.session).toBeNull();
    expect((await h.call("/api/cards/overview", { cookie: b })).json.today.newLeft).toBe(20);
    const sb = await start(b);
    expect(sb.id).not.toBe(sa.id);
    // B can't rate A's session even with its id.
    expect((await h.call("/api/cards/review", { body: { sessionId: sa.id, cardId: sb.current.card.id, rating: 3 }, cookie: b })).status).toBe(409);
  });

  it("export includes card data and deleting the account removes it", async () => {
    const email = "cards-export@example.com";
    const cookie = await h.signIn(email);
    const id = await userId(email);
    const s = await start(cookie);
    await rate(cookie, s, 3);
    const ex = (await h.call("/api/me/export", { cookie })).json;
    expect(ex.flashCards.reviews).toHaveLength(1);
    expect(ex.flashCards.cards[0].cardId).toBe(s.current.card.id);
    expect(ex.flashCards.activeSession.deck).toBe("SAA-C03");

    await h.call("/api/me", { method: "DELETE", body: {}, cookie });
    for (const table of ["reviews", "card_states", "card_sessions", "user_settings"]) {
      const n = await h.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?1`).bind(id).first<{ n: number }>();
      expect(n!.n, table).toBe(0);
    }
  });
  it("reset clears only the caller's card progress and keeps settings", async () => {
    expect((await h.call("/api/cards/reset", { body: { confirm: true } })).status).toBe(401);
    const email = "cards-reset@example.com";
    const cookie = await h.signIn(email);
    const other = await h.signIn("cards-reset-other@example.com");
    const id = await userId(email);
    const otherId = await userId("cards-reset-other@example.com");
    await h.call("/api/cards/settings", { method: "PUT", body: { newPerDay: 15 }, cookie });
    const s = await start(cookie);
    await rate(cookie, s, 3);
    const so = await start(other);
    await rate(other, so, 3);

    expect((await h.call("/api/cards/reset", { body: {}, cookie })).status).toBe(400);
    expect((await h.call("/api/cards/reset", { method: "POST", cookie })).status).toBe(415);
    expect((await h.call("/api/cards/reset", { body: { confirm: true }, cookie, headers: { Origin: "https://evil.example" } })).status).toBe(403);
    const r = await h.call("/api/cards/reset", { body: { confirm: true }, cookie });
    expect(r.status).toBe(200);

    const count = async (table: string, uid: string) => (await h.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?1`).bind(uid).first<{ n: number }>())!.n;
    for (const table of ["reviews", "card_states", "card_sessions"]) {
      expect(await count(table, id), table).toBe(0);
      expect(await count(table, otherId), `other ${table}`).toBeGreaterThan(0);
    }
    const o = (await h.call("/api/cards/overview", { cookie })).json;
    expect(o.settings.newPerDay).toBe(15);
    expect(o.exams[0].all).toMatchObject({ total, new: total, due: 0, mastered: 0, skipped: 0 });
    expect(o.today).toMatchObject({ reviewed: 0, streak: 0, newLeft: 15 });
    expect(o.session).toBeNull();
  });
});
