/**
 * Published exam questions and the pure parts of the exam engine: picking questions,
 * shuffling options and scoring (spec §4.4, decision 0014).
 * The bundle holds correct answers, so only Worker code may import this module.
 */
import bundleJson from "./questions.generated.json";

export interface BundleQuestion {
  id: string;
  exam: string;
  domain: string;
  task: string;
  services: string[];
  type: "single" | "multi";
  stem: string;
  options: { id: string; text: string }[];
  correct: string[];
  explanation: string;
  whyWrong: Record<string, string>;
  sources: string[];
}

export interface QuestionExam {
  code: string;
  name: string;
  questionCount: number;
  durationMinutes: number;
  passingScaledScore: number;
  scaleMin: number;
  scaleMax: number;
  domains: { id: string; name: string; weight: number }[];
}

export interface QuestionBundle {
  exams: QuestionExam[];
  questions: BundleQuestion[];
}

export const questionBundle = bundleJson as unknown as QuestionBundle;
export const questionById = new Map(questionBundle.questions.map((q) => [q.id, q]));
export const examByCode = new Map(questionBundle.exams.map((e) => [e.code, e]));

export type Rand = () => number;

/** Uniform random in [0, 1) from the Web Crypto API (Workers have no seeded Math.random guarantee). */
export const cryptoRand: Rand = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;

export function shuffle<T>(items: T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Questions per domain: weight × count, rounded by largest remainder so the parts add up. */
export function quota(domains: { id: string; weight: number }[], count: number): Map<string, number> {
  const raw = domains.map((d) => ({ id: d.id, exact: d.weight * count }));
  const out = new Map(raw.map((r) => [r.id, Math.floor(r.exact)]));
  let left = count - [...out.values()].reduce((a, b) => a + b, 0);
  for (const r of [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1))) {
    if (left-- <= 0) break;
    out.set(r.id, out.get(r.id)! + 1);
  }
  return out;
}

/**
 * Picks `need` questions per domain with no repeats, unseen questions first, then
 * returns them in a random order. Returns null when a domain has too few questions.
 */
export function pickQuestions(pool: BundleQuestion[], need: Map<string, number>, seen: Set<string>, rand: Rand): string[] | null {
  const picked: string[] = [];
  for (const [domain, n] of need) {
    const items = pool.filter((q) => q.domain === domain);
    if (items.length < n) return null;
    const fresh = shuffle(items.filter((q) => !seen.has(q.id)), rand);
    const old = shuffle(items.filter((q) => seen.has(q.id)), rand);
    picked.push(...[...fresh, ...old].slice(0, n).map((q) => q.id));
  }
  return shuffle(picked, rand);
}

/** An option that points at another option ("both of the above", "options A and B") keeps the order. */
const REFERS = /\b(all|none|both|either|neither) of the above\b|\boptions? [a-e]\b|\banswers? [a-e]\b/i;

export function optionOrder(q: BundleQuestion, rand: Rand): string[] {
  const ids = q.options.map((o) => o.id);
  return q.options.some((o) => REFERS.test(o.text)) ? ids : shuffle(ids, rand);
}

/** All-or-nothing: the selection must equal the correct set exactly. */
export function isCorrect(q: BundleQuestion, selected: string[]): boolean {
  const want = new Set(q.correct);
  return selected.length === want.size && selected.every((s) => want.has(s));
}

/**
 * Estimated scaled score: a straight line from scaleMin (0% correct) to scaleMax (100%).
 * It is not AWS's scoring method, which isn't published; the UI always labels it "Estimated".
 */
export function estimatedScaled(exam: Pick<QuestionExam, "scaleMin" | "scaleMax">, correct: number, total: number): number {
  if (total === 0) return exam.scaleMin;
  return Math.round(exam.scaleMin + ((exam.scaleMax - exam.scaleMin) * correct) / total);
}
