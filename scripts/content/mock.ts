import type { Exam } from "./schema.ts";

/**
 * Questions per domain for one mock exam: weight × questionCount, rounded by
 * largest remainder so the parts add up exactly.
 */
export function domainQuota(exam: Pick<Exam, "questionCount" | "domains">): Map<string, number> {
  const raw = exam.domains.map((d) => ({ id: d.id, exact: d.weight * exam.questionCount }));
  const out = new Map(raw.map((r) => [r.id, Math.floor(r.exact)]));
  let left = exam.questionCount - [...out.values()].reduce((a, b) => a + b, 0);
  const byRemainder = [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1));
  for (const r of byRemainder) {
    if (left <= 0) break;
    out.set(r.id, out.get(r.id)! + 1);
    left--;
  }
  return out;
}

/** Seeded PRNG (mulberry32) so mock assembly is reproducible in tests. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MockResult {
  ok: boolean;
  picked: string[];
  shortfall: Map<string, number>;
}

/** Assemble one mock exam from a pool of {id, domain}. No repeats. */
export function assembleMock(
  exam: Pick<Exam, "questionCount" | "domains">,
  pool: { id: string; domain: string }[],
  seed = 1,
): MockResult {
  const quota = domainQuota(exam);
  const rand = rng(seed);
  const picked: string[] = [];
  const shortfall = new Map<string, number>();
  for (const [domain, need] of quota) {
    const items = pool.filter((q) => q.domain === domain).map((q) => q.id);
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [items[i], items[j]] = [items[j]!, items[i]!];
    }
    picked.push(...items.slice(0, need));
    if (items.length < need) shortfall.set(domain, need - items.length);
  }
  return { ok: shortfall.size === 0, picked, shortfall };
}
