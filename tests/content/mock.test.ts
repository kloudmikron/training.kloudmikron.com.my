import { describe, expect, it } from "vitest";
import { assembleMock, domainQuota } from "../../scripts/content/mock.ts";

const saa = {
  questionCount: 65,
  domains: [
    { id: "d1", name: "", weight: 0.3, tasks: [] },
    { id: "d2", name: "", weight: 0.26, tasks: [] },
    { id: "d3", name: "", weight: 0.24, tasks: [] },
    { id: "d4", name: "", weight: 0.2, tasks: [] },
  ],
};

describe("mock exam", () => {
  it("splits 65 questions 19/17/16/13 for 30/26/24/20", () => {
    const q = domainQuota(saa);
    expect([...q.values()]).toEqual([19, 17, 16, 13]);
    expect([...q.values()].reduce((a, b) => a + b)).toBe(65);
  });

  it("assembles without repeats and reports shortfalls", () => {
    const pool = ["d1", "d2", "d3", "d4"].flatMap((d, i) => Array.from({ length: 20 - i * 5 }, (_, n) => ({ id: `${d}-${n}`, domain: d })));
    const r = assembleMock(saa, pool, 7);
    expect(new Set(r.picked).size).toBe(r.picked.length);
    expect(r.ok).toBe(false);
    expect(r.shortfall.get("d3")).toBe(6);
    expect(r.shortfall.get("d4")).toBe(8);
    expect(r.shortfall.has("d1")).toBe(false);
  });

  it("is reproducible for a seed", () => {
    const pool = Array.from({ length: 100 }, (_, n) => ({ id: `q${n}`, domain: ["d1", "d2", "d3", "d4"][n % 4]! }));
    expect(assembleMock(saa, pool, 3).picked).toEqual(assembleMock(saa, pool, 3).picked);
    expect(assembleMock(saa, pool, 3).ok).toBe(true);
  });
});
