import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { type BundleQuestion, estimatedScaled, isCorrect, optionOrder, pickQuestions, quota, shuffle } from "../../src/worker/questions.ts";

/** Seeded generator so the tests are repeatable (mulberry32). */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
/** Made-up questions for the engine tests. Not exam content. */
const q = (id: string, domain: string, over: Partial<BundleQuestion> = {}): BundleQuestion => ({
  id,
  exam: "X",
  domain,
  task: "1.1",
  services: ["Amazon S3"],
  type: "single",
  stem: "stem",
  options: ["a", "b", "c", "d"].map((o) => ({ id: o, text: `Choice ${o.toUpperCase()} text` })),
  correct: ["a"],
  explanation: "because",
  whyWrong: {},
  sources: [],
  ...over,
});

describe("exam engine helpers", () => {
  it("splits a count by weight and the parts add up", () => {
    const saa = [
      { id: "d1", weight: 0.3 },
      { id: "d2", weight: 0.26 },
      { id: "d3", weight: 0.24 },
      { id: "d4", weight: 0.2 },
    ];
    expect(Object.fromEntries(quota(saa, 65))).toEqual({ d1: 19, d2: 17, d3: 16, d4: 13 });
    for (const n of [1, 7, 10, 33]) expect([...quota(saa, n).values()].reduce((a, b) => a + b)).toBe(n);
  });

  it("shuffle keeps every item", () => {
    const r = seeded(1);
    expect(shuffle([1, 2, 3, 4, 5], r).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("picks unseen first, never repeats, and refuses a short domain", () => {
    const pool = [...Array(6)].map((_, i) => q(`x-d1-000${i}`, "d1"));
    const seen = new Set(["x-d1-0000", "x-d1-0001", "x-d1-0002"]);
    const ids = pickQuestions(pool, new Map([["d1", 3]]), seen, seeded(2))!;
    expect(ids.sort()).toEqual(["x-d1-0003", "x-d1-0004", "x-d1-0005"]);
    const more = pickQuestions(pool, new Map([["d1", 5]]), seen, seeded(3))!;
    expect(new Set(more).size).toBe(5);
    expect(more.filter((id) => !seen.has(id))).toHaveLength(3);
    expect(pickQuestions(pool, new Map([["d1", 7]]), seen, seeded(4))).toBeNull();
  });

  it("keeps option order when an option refers to another", () => {
    const plain = q("x-d1-0001", "d1");
    const refers = q("x-d1-0002", "d1", { options: [...plain.options.slice(0, 3), { id: "d", text: "Both of the above" }] });
    expect(optionOrder(refers, seeded(5))).toEqual(["a", "b", "c", "d"]);
    const seen = new Set<string>();
    for (let s = 0; s < 20; s++) seen.add(optionOrder(plain, seeded(s)).join(""));
    expect(seen.size).toBeGreaterThan(1);
  });

  it("scores all-or-nothing", () => {
    const m = q("x-d1-0003", "d1", { type: "multi", correct: ["a", "c"] });
    expect(isCorrect(m, ["c", "a"])).toBe(true);
    expect(isCorrect(m, ["a"])).toBe(false);
    expect(isCorrect(m, ["a", "b"])).toBe(false);
    expect(isCorrect(m, [])).toBe(false);
  });

  it("estimates a scaled score on a straight line", () => {
    const scale = { scaleMin: 100, scaleMax: 1000 };
    expect(estimatedScaled(scale, 0, 65)).toBe(100);
    expect(estimatedScaled(scale, 65, 65)).toBe(1000);
    expect(estimatedScaled(scale, 46, 65)).toBe(737);
    expect(estimatedScaled(scale, 0, 0)).toBe(100);
  });
});

describe("answer security", () => {
  it("no browser code imports the question bundle", () => {
    const root = fileURLToPath(new URL("../..", import.meta.url));
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : /\.(ts|tsx)$/.test(f) ? [join(dir, f)] : []));
    const offenders = [...files(join(root, "src/web")), ...files(join(root, "src/shared"))].filter((f) => /questions(\.generated(\.json)?|\.ts)?["']/.test(readFileSync(f, "utf8")) && /worker\/questions|questions\.generated/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
