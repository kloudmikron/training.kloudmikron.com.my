/**
 * Text similarity for near-duplicate (inside our bank) and near-copy (against the
 * private legacy bank) checks. Pure functions; no I/O.
 */

const STOP = new Set(
  "a an the and or of to in on for with by is are be as at from that this which it its their they them should will can must has have was were into than then so such these those what when how who does do not only".split(
    " ",
  ),
);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9']+/g, " ")
    .trim();
}

export function words(text: string): string[] {
  const n = normalize(text);
  return n ? n.split(" ") : [];
}

/** Word n-gram set (stopwords kept: copied phrasing matters). */
export function shingles(text: string, n = 3): Set<string> {
  const w = words(text);
  const out = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
}

/** Share of A's shingles also found in B. 1 = all of A appears in B. */
export function containment(a: Set<string>, b: Set<string>): number {
  if (a.size === 0) return 0;
  let hit = 0;
  for (const s of a) if (b.has(s)) hit++;
  return hit / a.size;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const s of a) if (b.has(s)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Term-frequency vector of content unigrams + bigrams (stopwords dropped). */
export function termVector(text: string): Map<string, number> {
  const w = words(text).filter((t) => !STOP.has(t));
  const v = new Map<string, number>();
  const add = (k: string) => v.set(k, (v.get(k) ?? 0) + 1);
  for (let i = 0; i < w.length; i++) {
    add(w[i]!);
    if (i + 1 < w.length) add(`${w[i]} ${w[i + 1]}`);
  }
  return v;
}

export function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [k, x] of a) {
    na += x * x;
    const y = b.get(k);
    if (y) dot += x * y;
  }
  for (const y of b.values()) nb += y * y;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export interface Fingerprint {
  shingles: Set<string>;
  vector: Map<string, number>;
}

export function fingerprint(text: string): Fingerprint {
  return { shingles: shingles(text), vector: termVector(text) };
}

export interface Score {
  /** Share of the candidate's 3-word phrases found in the other text (copied phrasing). */
  containment: number;
  /** Cosine similarity of content words and word pairs (shared topic and wording). */
  cosine: number;
  /** Mean of the two: the main number used for thresholds. */
  score: number;
}

export function compare(candidate: Fingerprint, other: Fingerprint): Score {
  const c = containment(candidate.shingles, other.shingles);
  const k = cosine(candidate.vector, other.vector);
  return { containment: c, cosine: k, score: (c + k) / 2 };
}

export interface Thresholds {
  /** Reject when score >= this. */
  reject: number;
  /** Reject when phrase containment alone >= this. */
  rejectContainment: number;
  /** Send for human review when score >= this. */
  review: number;
}

/**
 * Against the private legacy dump bank. Calibrated 2026-12-10 on the SAA dump
 * (see docs/decisions/0001-content-checks.md): catches 100% of light and ~90% of
 * heavy synthetic rewrites; flags ~9% of distinct dump pairs.
 */
export const NEAR_COPY: Thresholds = { reject: 0.42, rejectContainment: 0.25, review: 0.35 };
/** Inside our own bank: only near-identical items fail; same-topic items pass. */
export const NEAR_DUPLICATE: Thresholds = { reject: 0.6, rejectContainment: 0.5, review: 0.5 };

export function verdict(s: Score, t: Thresholds): "reject" | "review" | "ok" {
  if (s.score >= t.reject || s.containment >= t.rejectContainment) return "reject";
  if (s.score >= t.review) return "review";
  return "ok";
}

/** The text that identifies a question: stem plus options. */
export function questionText(stem: string, options: string[]): string {
  return [stem, ...options].join(" \n ");
}
