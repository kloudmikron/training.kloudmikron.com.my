import { describe, expect, it } from "vitest";
import { buildBundle } from "../scripts/content/bundle.ts";
import { clozeParts, inDeck, type BundleCard } from "../src/shared/cards.ts";
import { dayKey, endOfDay, fromJson, isMastered, newCard, previews, Rating, review, State, streak, toJson, validTimeZone } from "../src/worker/schedule.ts";

const T = Date.UTC(2026, 11, 11, 3, 0, 0); // 11:00 in Kuala Lumpur
const DAY = 86_400_000;

describe("FSRS scheduling", () => {
  it("orders the four ratings from soonest to latest", () => {
    const p = previews(newCard(T), T);
    expect(p["1"]).toBeLessThan(p["2"]);
    expect(p["2"]).toBeLessThan(p["3"]);
    expect(p["3"]).toBeLessThan(p["4"]);
    expect(p["4"]).toBeGreaterThanOrEqual(DAY);
  });

  it("is deterministic and survives a JSON round trip", () => {
    const a = review(newCard(T), T, Rating.Good);
    const b = fromJson(toJson(a));
    expect(b.due.getTime()).toBe(a.due.getTime());
    expect(review(b, T + DAY, Rating.Good)).toEqual(review(a, T + DAY, Rating.Good));
  });

  it("Again after a successful review counts a lapse and schedules sooner than Good", () => {
    let c = review(newCard(T), T, Rating.Easy);
    expect(c.state).toBe(State.Review);
    const later = c.due.getTime();
    const good = review(c, later, Rating.Good);
    c = review(c, later, Rating.Again);
    expect(c.lapses).toBe(1);
    expect(c.due.getTime()).toBeLessThan(good.due.getTime());
  });

  it("mastered means a review card with three weeks of stability", () => {
    expect(isMastered(State.Review, 21)).toBe(true);
    expect(isMastered(State.Review, 20.9)).toBe(false);
    expect(isMastered(State.Learning, 30)).toBe(false);
  });
});

describe("local days", () => {
  it("uses the user's time zone for the day and its end", () => {
    expect(dayKey(T, "Asia/Kuala_Lumpur")).toBe("2026-12-11");
    expect(dayKey(Date.UTC(2026, 11, 11, 17, 0), "Asia/Kuala_Lumpur")).toBe("2026-12-12");
    expect(endOfDay(T, "Asia/Kuala_Lumpur")).toBe(Date.UTC(2026, 11, 11, 16, 0));
    expect(endOfDay(T, "America/New_York")).toBe(Date.UTC(2026, 11, 11, 5, 0));
  });

  it("counts a streak ending today or yesterday", () => {
    const tz = "Asia/Kuala_Lumpur";
    expect(streak([], T, tz)).toBe(0);
    expect(streak([T, T - DAY, T - 2 * DAY, T - 4 * DAY], T, tz)).toBe(3);
    expect(streak([T - DAY, T - 2 * DAY], T, tz)).toBe(2);
    expect(streak([T - 2 * DAY], T, tz)).toBe(0);
  });

  it("accepts only real IANA time zones", () => {
    expect(validTimeZone("Asia/Kuala_Lumpur")).toBe(true);
    expect(validTimeZone("Mars/Olympus")).toBe(false);
    expect(validTimeZone(5)).toBe(false);
  });
});

describe("card bundle", () => {
  const b = buildBundle();
  it("ships only published cards, each with a source", () => {
    expect(b.cards.length).toBeGreaterThan(0);
    for (const c of b.cards) {
      expect(c.sources.length, c.id).toBeGreaterThan(0);
      expect(c.domain, c.id).toMatch(/^d\d+$/);
    }
    expect(new Set(b.cards.map((c) => c.id)).size).toBe(b.cards.length);
  });

  it("matches decks by exam, domain and service", () => {
    const card = { exam: "SAA-C03", domain: "d1", services: ["Amazon S3"] } as BundleCard;
    expect(inDeck(card, "SAA-C03")).toBe(true);
    expect(inDeck(card, "SAA-C03/d1")).toBe(true);
    expect(inDeck(card, "SAA-C03/d2")).toBe(false);
    expect(inDeck(card, "SAA-C03/s/Amazon S3")).toBe(true);
    expect(inDeck(card, "SAA-C03/s/Amazon EC2")).toBe(false);
    expect(inDeck(card, "CLF-C02")).toBe(false);
  });

  it("splits cloze text into blanks", () => {
    expect(clozeParts("NACLs are {{c1::stateless}}; SGs are {{c2::stateful}}.")).toEqual([
      { text: "NACLs are ", answer: false },
      { text: "stateless", answer: true },
      { text: "; SGs are ", answer: false },
      { text: "stateful", answer: true },
      { text: ".", answer: false },
    ]);
  });
});
