/**
 * FSRS scheduling (plan D11) and the local-day maths the daily queue needs.
 * Pure functions: no database access, so they are easy to unit test.
 */
import { type Card, createEmptyCard, fsrs, type Grade, Rating, State } from "ts-fsrs";

/** Fuzz off so the same history always gives the same schedule (tests, replays). */
export const scheduler = fsrs({ enable_fuzz: false, enable_short_term: true });

/** A card whose next step is within this window comes back in the same session ("learn ahead"). */
export const LEARN_AHEAD_MS = 20 * 60_000;
/** A card counts as mastered once FSRS expects to keep it for three weeks. */
export const MASTERED_STABILITY_DAYS = 21;
export const DEFAULT_TIME_ZONE = "Asia/Kuala_Lumpur";
export const DEFAULT_NEW_PER_DAY = 20;
export const MAX_NEW_PER_DAY = 200;

export { Rating, State };
export type { Grade };

export const newCard = (now: number): Card => createEmptyCard(new Date(now));

export const toJson = (c: Card) => JSON.stringify(c);
export function fromJson(raw: string): Card {
  const c = JSON.parse(raw) as Card & { due: string; last_review?: string };
  return { ...c, due: new Date(c.due), last_review: c.last_review ? new Date(c.last_review) : undefined };
}

export function review(card: Card, now: number, rating: Grade) {
  return scheduler.next(card, new Date(now), rating).card;
}

/** Milliseconds until the card is next due for each rating, for the buttons' labels. */
export function previews(card: Card, now: number): Record<"1" | "2" | "3" | "4", number> {
  const r = scheduler.repeat(card, new Date(now));
  const ms = (g: Grade) => r[g].card.due.getTime() - now;
  return { "1": ms(Rating.Again), "2": ms(Rating.Hard), "3": ms(Rating.Good), "4": ms(Rating.Easy) };
}

export const isMastered = (state: number, stability: number) => state === State.Review && stability >= MASTERED_STABILITY_DAYS;

export function validTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** "2026-12-11": the calendar day of `ms` in the time zone. */
export function dayKey(ms: number, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}

/** Time-zone offset in ms at `ms` (local minus UTC). */
function offset(ms: number, tz: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, Number(x.value)]),
  ) as Record<string, number>;
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(ms / 1000) * 1000;
}

/** First instant of the next local day: cards due before this count as due today. */
export function endOfDay(ms: number, tz: string): number {
  const [y, m, d] = dayKey(ms, tz).split("-").map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d + 1);
  return guess - offset(guess, tz);
}

/** Days in a row with at least one review, ending today (or yesterday, if none yet today). */
export function streak(reviewTimes: number[], now: number, tz: string): number {
  const days = new Set(reviewTimes.map((t) => dayKey(t, tz)));
  const DAY = 86_400_000;
  let at = now;
  if (!days.has(dayKey(at, tz))) at -= DAY;
  let n = 0;
  while (days.has(dayKey(at, tz))) {
    n++;
    at -= DAY;
  }
  return n;
}
