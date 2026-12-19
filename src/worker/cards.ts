/**
 * Flash cards API (plan Phase 3), mounted at /api/cards behind requireUser.
 * One active session per user lives in card_sessions; the queue is the list of card ids
 * still to show, so any device signed in to the account continues from the same place.
 */
import { Hono, type Context } from "hono";
import { z } from "zod";
import bundleJson from "../shared/cards.generated.json";
import { type BundleCard, type CardBundle, inDeck } from "../shared/cards.ts";
import { requireUser } from "./auth.ts";
import { forUser } from "./db.ts";
import type { AppEnv } from "./env.ts";
import {
  DEFAULT_NEW_PER_DAY,
  DEFAULT_TIME_ZONE,
  dayKey,
  endOfDay,
  fromJson,
  type Grade,
  isMastered,
  LEARN_AHEAD_MS,
  MAX_NEW_PER_DAY,
  newCard,
  previews,
  review,
  State,
  streak,
  toJson,
  validTimeZone,
} from "./schedule.ts";

export const bundle = bundleJson as CardBundle;
const byId = new Map(bundle.cards.map((c) => [c.id, c]));
const DAY = 86_400_000;

type StateRow = { card_id: string; due: number; state: number; stability: number; suspended: number; fsrs: string; first_reviewed_at: number | null };
type SessionRow = { id: string; deck: string; queue: string; total: number; done: number; created_at: number; updated_at: number };
type Settings = { newPerDay: number; timeZone: string; excludedServices: string[] };

/** Every service name that has cards: the only names a user can leave out. */
const knownServices = new Set(bundle.cards.flatMap((card) => card.services));
const MAX_EXCLUDED = 300;

/** Decision 0025: a card is out of study when any of its services is excluded. */
const excluded = (card: BundleCard, set: Settings) => set.excludedServices.length > 0 && card.services.some((s) => set.excludedServices.includes(s));

function parseExcluded(raw: string | null | undefined): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && knownServices.has(x)) : [];
  } catch {
    return [];
  }
}

/** Never studied: no row, or only a row left behind by "I know this" that was later restored. */
const unseen = (s: StateRow | undefined) => !s || (!s.suspended && s.state === State.New && !s.first_reviewed_at);

const db = (c: Context<AppEnv>) => forUser(c.env.DB, c.get("user")!.id);

/** A deck id is valid when it names an exam, one of its domains, or a service with cards. */
function validDeck(deck: string): boolean {
  const [exam, kind, ...rest] = deck.split("/");
  const e = bundle.exams.find((x) => x.code === exam);
  if (!e) return false;
  if (kind === undefined) return true;
  if (kind === "s") return bundle.cards.some((card) => inDeck(card, deck)) && rest.length > 0;
  return rest.length === 0 && e.domains.some((d) => d.id === kind);
}

async function settings(c: Context<AppEnv>): Promise<Settings> {
  const row = await db(c)
    .prepare("SELECT new_per_day, time_zone, excluded_services FROM user_settings WHERE user_id = ?1")
    .first<{ new_per_day: number; time_zone: string; excluded_services: string }>();
  return { newPerDay: row?.new_per_day ?? DEFAULT_NEW_PER_DAY, timeZone: row?.time_zone ?? DEFAULT_TIME_ZONE, excludedServices: parseExcluded(row?.excluded_services) };
}

async function states(c: Context<AppEnv>): Promise<Map<string, StateRow>> {
  const rows = await db(c)
    .prepare("SELECT card_id, due, state, stability, suspended, fsrs, first_reviewed_at FROM card_states WHERE user_id = ?1")
    .all<StateRow>();
  return new Map(rows.results.map((r) => [r.card_id, r]));
}

/** How many new cards the user started today, in their time zone. */
function newStartedToday(all: Map<string, StateRow>, now: number, tz: string): number {
  const today = dayKey(now, tz);
  let n = 0;
  for (const s of all.values()) if (s.first_reviewed_at && now - s.first_reviewed_at < 2 * DAY && dayKey(s.first_reviewed_at, tz) === today) n++;
  return n;
}

function buildQueue(deck: string, all: Map<string, StateRow>, set: Settings, now: number): string[] {
  const cards = bundle.cards.filter((card) => inDeck(card, deck) && !excluded(card, set));
  const until = endOfDay(now, set.timeZone);
  const due = cards
    .map((card) => all.get(card.id))
    .filter((s): s is StateRow => !!s && !s.suspended && s.state !== State.New && s.due < until)
    .sort((a, b) => a.due - b.due)
    .map((s) => s.card_id);
  const left = Math.max(0, set.newPerDay - newStartedToday(all, now, set.timeZone));
  const fresh = cards.filter((card) => unseen(all.get(card.id))).slice(0, left).map((card) => card.id);
  return [...due, ...fresh];
}

function sessionView(row: SessionRow, all: Map<string, StateRow>, now: number) {
  const queue = JSON.parse(row.queue) as string[];
  const id = queue[0];
  const card: BundleCard | undefined = id ? byId.get(id) : undefined;
  const state = id ? all.get(id) : undefined;
  return {
    id: row.id,
    deck: row.deck,
    total: row.total,
    done: row.done,
    remaining: queue.length,
    updatedAt: row.updated_at,
    current: card ? { card, isNew: unseen(state), previews: previews(state ? fromJson(state.fsrs) : newCard(now), now) } : null,
  };
}

async function loadSession(c: Context<AppEnv>) {
  return db(c).prepare("SELECT id, deck, queue, total, done, created_at, updated_at FROM card_sessions WHERE user_id = ?1").first<SessionRow>();
}

/** The session after a change; the client shows `current` next. */
async function sessionResponse(c: Context<AppEnv>, now: number) {
  const row = await loadSession(c);
  return { session: row ? sessionView(row, await states(c), now) : null };
}

const ratingBody = z.object({ sessionId: z.string().uuid(), cardId: z.string().max(64), rating: z.number().int().min(1).max(4), elapsedMs: z.number().int().min(0).max(3_600_000).optional() }).strict();
const skipBody = z.object({ sessionId: z.string().uuid(), cardId: z.string().max(64) }).strict();
const deckBody = z.object({ deck: z.string().max(120), timeZone: z.string().max(64).optional() }).strict();
const resetBody = z.object({ confirm: z.literal(true) }).strict();
const settingsBody = z
  .object({
    newPerDay: z.number().int().min(0).max(MAX_NEW_PER_DAY).optional(),
    timeZone: z.string().max(64).optional(),
    excludedServices: z.array(z.string().max(120)).max(MAX_EXCLUDED).optional(),
  })
  .strict();

async function json<T extends z.ZodType>(c: Context<AppEnv>, schema: T): Promise<z.infer<T> | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

async function saveSettings(c: Context<AppEnv>, next: Settings, now: number) {
  await db(c)
    .prepare(
      "INSERT INTO user_settings (user_id, new_per_day, time_zone, excluded_services, updated_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(user_id) DO UPDATE SET new_per_day = excluded.new_per_day, time_zone = excluded.time_zone, excluded_services = excluded.excluded_services, updated_at = excluded.updated_at",
      next.newPerDay,
      next.timeZone,
      JSON.stringify(next.excludedServices),
      now,
    )
    .run();
}

export const cardRoutes = new Hono<AppEnv>()
  .use("*", requireUser)

  /** Decks with counts, today's numbers, settings and the active session (if any). */
  .get("/overview", async (c) => {
    const now = Date.now();
    let set = await settings(c);
    const tz = c.req.query("tz");
    if (validTimeZone(tz) && tz !== set.timeZone) {
      set = { ...set, timeZone: tz };
      await saveSettings(c, set, now);
    }
    const all = await states(c);
    const until = endOfDay(now, set.timeZone);
    const deckStats = (deck: string, skipExcluded = true) => {
      const cards = bundle.cards.filter((card) => inDeck(card, deck) && !(skipExcluded && excluded(card, set)));
      let fresh = 0, due = 0, mastered = 0, skipped = 0;
      for (const card of cards) {
        const s = all.get(card.id);
        if (unseen(s)) fresh++;
        else if (s!.suspended) skipped++;
        else {
          if (s!.state !== State.New && s!.due < until) due++;
          if (isMastered(s!.state, s!.stability)) mastered++;
        }
      }
      return { deck, total: cards.length, new: fresh, due, mastered, skipped };
    };
    const exams = bundle.exams.map((e) => {
      const services = [...new Set(bundle.cards.filter((card) => card.exam === e.code).flatMap((card) => card.services))].sort((a, b) => a.localeCompare(b));
      return {
        code: e.code,
        name: e.name,
        all: deckStats(e.code),
        domains: e.domains.map((d) => ({ id: d.id, name: d.name, ...deckStats(`${e.code}/${d.id}`) })),
        services: services.map((name) => ({ name, ...deckStats(`${e.code}/s/${name}`, false) })),
      };
    });

    const since = now - 400 * DAY;
    const reviews = await db(c).prepare("SELECT reviewed_at, rating, state_before FROM reviews WHERE user_id = ?1 AND reviewed_at > ?2", since).all<{ reviewed_at: number; rating: number; state_before: number }>();
    const today = dayKey(now, set.timeZone);
    const recall = reviews.results.filter((r) => r.state_before === State.Review && r.reviewed_at > now - 30 * DAY);
    const newLeft = Math.max(0, set.newPerDay - newStartedToday(all, now, set.timeZone));
    const session = await loadSession(c);
    return c.json({
      settings: set,
      today: {
        due: exams.reduce((n, e) => n + e.all.due, 0),
        newLeft,
        reviewed: reviews.results.filter((r) => dayKey(r.reviewed_at, set.timeZone) === today).length,
        streak: streak(reviews.results.map((r) => r.reviewed_at), now, set.timeZone),
        retention: recall.length ? recall.filter((r) => r.rating > 1).length / recall.length : null,
        retentionSample: recall.length,
      },
      exams,
      session: session ? { id: session.id, deck: session.deck, total: session.total, done: session.done, remaining: (JSON.parse(session.queue) as string[]).length, updatedAt: session.updated_at } : null,
    });
  })

  .get("/session", async (c) => c.json(await sessionResponse(c, Date.now())))

  /** Start a session on a deck. Replaces any active one: the app asks the user first. */
  .post("/session", async (c) => {
    const body = await json(c, deckBody);
    if (!body || !validDeck(body.deck)) return c.json({ error: "invalid_input" }, 400);
    const now = Date.now();
    let set = await settings(c);
    if (body.timeZone && validTimeZone(body.timeZone) && body.timeZone !== set.timeZone) {
      set = { ...set, timeZone: body.timeZone };
      await saveSettings(c, set, now);
    }
    const queue = buildQueue(body.deck, await states(c), set, now);
    if (!queue.length) return c.json({ session: null, nothingDue: true });
    await db(c)
      .prepare(
        "INSERT INTO card_sessions (user_id, id, deck, queue, total, done, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?6) ON CONFLICT(user_id) DO UPDATE SET id = excluded.id, deck = excluded.deck, queue = excluded.queue, total = excluded.total, done = 0, created_at = excluded.created_at, updated_at = excluded.updated_at",
        crypto.randomUUID(),
        body.deck,
        JSON.stringify(queue),
        queue.length,
        now,
      )
      .run();
    return c.json(await sessionResponse(c, now));
  })

  .delete("/session", async (c) => {
    await db(c).prepare("DELETE FROM card_sessions WHERE user_id = ?1").run();
    return c.json({ session: null });
  })

  /** Rate the current card. 409 when another device moved the session on: the reply has the latest. */
  .post("/review", async (c) => {
    const body = await json(c, ratingBody);
    if (!body) return c.json({ error: "invalid_input" }, 400);
    const now = Date.now();
    const row = await loadSession(c);
    const queue = row ? (JSON.parse(row.queue) as string[]) : [];
    if (!row || row.id !== body.sessionId || queue[0] !== body.cardId) return c.json({ error: "session_changed", ...(await sessionResponse(c, now)) }, 409);

    const existing = (await states(c)).get(body.cardId);
    const before = existing ? fromJson(existing.fsrs) : newCard(now);
    const after = review(before, now, body.rating as Grade);
    queue.shift();
    const again = after.due.getTime() - now < LEARN_AHEAD_MS;
    if (again) queue.push(body.cardId);
    const d = db(c);
    await c.env.DB.batch([
      d.prepare(
        "INSERT INTO reviews (user_id, id, card_id, rating, state_before, reviewed_at, elapsed_ms) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        crypto.randomUUID(),
        body.cardId,
        body.rating,
        before.state,
        now,
        body.elapsedMs ?? null,
      ),
      d.prepare(
        "INSERT INTO card_states (user_id, card_id, due, state, stability, reps, lapses, fsrs, suspended, first_reviewed_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9, ?9) ON CONFLICT(user_id, card_id) DO UPDATE SET due = excluded.due, state = excluded.state, stability = excluded.stability, reps = excluded.reps, lapses = excluded.lapses, fsrs = excluded.fsrs, updated_at = excluded.updated_at, first_reviewed_at = COALESCE(card_states.first_reviewed_at, excluded.first_reviewed_at)",
        body.cardId,
        after.due.getTime(),
        after.state,
        after.stability,
        after.reps,
        after.lapses,
        toJson(after),
        now,
      ),
      d.prepare("UPDATE card_sessions SET queue = ?2, done = done + ?3, updated_at = ?4 WHERE user_id = ?1", JSON.stringify(queue), again ? 0 : 1, now),
    ]);
    return c.json(await sessionResponse(c, now));
  })

  /** "I know this": take the card out of study until the user brings skipped cards back. */
  .post("/skip", async (c) => {
    const body = await json(c, skipBody);
    if (!body) return c.json({ error: "invalid_input" }, 400);
    const now = Date.now();
    const row = await loadSession(c);
    const queue = row ? (JSON.parse(row.queue) as string[]) : [];
    if (!row || row.id !== body.sessionId || queue[0] !== body.cardId) return c.json({ error: "session_changed", ...(await sessionResponse(c, now)) }, 409);
    const rest = queue.filter((id) => id !== body.cardId);
    const d = db(c);
    await c.env.DB.batch([
      d.prepare(
        "INSERT INTO card_states (user_id, card_id, due, state, stability, reps, lapses, fsrs, suspended, first_reviewed_at, updated_at) VALUES (?1, ?2, ?3, 0, 0, 0, 0, ?4, 1, NULL, ?3) ON CONFLICT(user_id, card_id) DO UPDATE SET suspended = 1, updated_at = excluded.updated_at",
        body.cardId,
        now,
        toJson(newCard(now)),
      ),
      d.prepare("UPDATE card_sessions SET queue = ?2, done = done + 1, updated_at = ?3 WHERE user_id = ?1", JSON.stringify(rest), now),
    ]);
    return c.json(await sessionResponse(c, now));
  })

  /** Bring back cards skipped with "I know this" in a deck. */
  .post("/restore", async (c) => {
    const body = await json(c, deckBody);
    if (!body || !validDeck(body.deck)) return c.json({ error: "invalid_input" }, 400);
    const ids = [...(await states(c)).values()].filter((s) => s.suspended && byId.has(s.card_id) && inDeck(byId.get(s.card_id)!, body.deck)).map((s) => s.card_id);
    const d = db(c);
    const now = Date.now();
    if (ids.length) await c.env.DB.batch(ids.map((id) => d.prepare("UPDATE card_states SET suspended = 0, updated_at = ?3 WHERE user_id = ?1 AND card_id = ?2", id, now)));
    return c.json({ restored: ids.length });
  })

  /**
   * Reset all flash card progress (issue #56, decision 0022): card states, the active session
   * and the review log go, so every card is new again. Settings and exam history stay.
   */
  .post("/reset", async (c) => {
    if (!(await json(c, resetBody))) return c.json({ error: "invalid_input" }, 400);
    const d = db(c);
    await c.env.DB.batch([
      d.prepare("DELETE FROM card_states WHERE user_id = ?1"),
      d.prepare("DELETE FROM card_sessions WHERE user_id = ?1"),
      d.prepare("DELETE FROM reviews WHERE user_id = ?1"),
    ]);
    return c.json({ ok: true });
  })

  .put("/settings", async (c) => {
    const body = await json(c, settingsBody);
    if (!body || (body.timeZone !== undefined && !validTimeZone(body.timeZone))) return c.json({ error: "invalid_input" }, 400);
    if (body.excludedServices?.some((s) => !knownServices.has(s))) return c.json({ error: "invalid_input" }, 400);
    if (body.excludedServices) body.excludedServices = [...new Set(body.excludedServices)].sort((a, b) => a.localeCompare(b));
    const next = { ...(await settings(c)), ...body };
    await saveSettings(c, next, Date.now());
    return c.json({ settings: next });
  });
