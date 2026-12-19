import type { Coverage } from "./coverage.ts";
import { assembleMock, domainQuota } from "./mock.ts";
import { cardSchema, questionSchema, type Card, type Exam, type Question } from "./schema.ts";
import { compare, fingerprint, NEAR_DUPLICATE, questionText, verdict } from "./similarity.ts";
import { stemOf, type RawFile } from "./bank.ts";
import { GROUP_ID, type ConfusableGroup } from "./confusables.ts";

export interface Finding {
  level: "error" | "warning";
  where: string;
  message: string;
}

export interface CheckInput {
  exam: Exam;
  coverage: Coverage;
  questions: RawFile[];
  cards: RawFile[];
  /** Confusable service groups; omitted when the exam has none. */
  confusables?: ConfusableGroup[];
}

export interface CheckOptions {
  /** Launch gate: coverage minimums, mock assembly and difficulty mix become errors. */
  launch?: boolean;
}

export interface BulletCount {
  id: string;
  target: number;
  active: number;
  published: number;
}

export interface CheckResult {
  findings: Finding[];
  questions: Question[];
  cards: Card[];
  bullets: BulletCount[];
  byDomain: Record<string, { active: number; published: number; quota: number }>;
  byStatus: Record<string, number>;
  groups: GroupCount[];
}

export interface GroupCount {
  id: string;
  cards: number;
  questions: number;
}

const DIFFICULTY_MIX = { 1: 0.3, 2: 0.5, 3: 0.2 } as const;
const MIX_TOLERANCE = 0.1;

export function runChecks(input: CheckInput, opts: CheckOptions = {}): CheckResult {
  const { exam, coverage } = input;
  const findings: Finding[] = [];
  const err = (where: string, message: string) => findings.push({ level: "error", where, message });
  const warn = (where: string, message: string) => findings.push({ level: "warning", where, message });
  const gate = opts.launch ? err : warn;

  const bulletById = new Map(coverage.bullets.map((b) => [b.id, b]));
  const tasksByDomain = new Map(exam.domains.map((d) => [d.id, new Set(d.tasks)]));

  // Coverage file agrees with the exam config.
  for (const b of coverage.bullets) {
    if (!tasksByDomain.get(b.domain)?.has(b.task)) err(exam.coverageFile, `bullet ${b.id}: task ${b.task} is not in ${b.domain} of the exam config`);
  }

  // Confusable groups: valid ids, known service names, a source each.
  const groups = input.confusables ?? [];
  const groupById = new Map<string, ConfusableGroup>();
  const groupsFile = exam.confusablesFile ?? "confusables";
  for (const g of groups) {
    const where = `${groupsFile}: ${g.id || "(no id)"}`;
    if (!GROUP_ID.test(g.id)) err(where, "group_id must be lowercase words joined by hyphens");
    if (groupById.has(g.id)) err(where, "group_id is used twice");
    groupById.set(g.id, g);
    if (g.compares.length < 2) err(where, "compares needs at least 2 things");
    if (!g.services.length) err(where, "services is empty");
    if (!g.distinction) err(where, "distinction is empty");
    if (!g.sources.length) err(where, "needs at least one AWS source");
    for (const u of g.sources) if (!/^https:\/\/([a-z0-9-]+\.)*aws\.amazon\.com\//.test(u)) err(where, `source ${u} is not an AWS page`);
    for (const s of g.services) {
      if (coverage.outOfScope.has(s)) err(where, `service "${s}" is out of scope for ${exam.code}`);
      else if (!coverage.knownServices.has(s)) err(where, `service "${s}" is not a name from the coverage file`);
    }
  }
  const checkCompares = (compares: string[], services: string[], path: string) => {
    for (const id of compares) {
      const g = groupById.get(id);
      if (!g) {
        err(path, `compares "${id}" is not a confusable group`);
        continue;
      }
      // A comparison names at least two of the group's services, unless the group is features of one service.
      const named = g.services.filter((s) => services.includes(s)).length;
      if (named < Math.min(2, g.services.length)) warn(path, `compares "${id}" but names ${named} of its services (${g.services.join(", ")})`);
    }
  };

  const seenIds = new Map<string, string>();
  const checkId = (id: string, path: string) => {
    const prev = seenIds.get(id);
    if (prev) err(path, `id ${id} is also used by ${prev}`);
    else seenIds.set(id, path);
    if (stemOf(path) !== id) err(path, `file name must be ${id}.yaml`);
  };
  const checkServices = (services: string[], path: string) => {
    for (const s of services) {
      if (coverage.outOfScope.has(s)) err(path, `service "${s}" is out of scope for ${exam.code}`);
      else if (!coverage.knownServices.has(s)) warn(path, `service "${s}" is not a name from the coverage file`);
    }
  };

  // ---- Questions
  const questions: Question[] = [];
  for (const f of input.questions) {
    if (f.parseError) {
      err(f.path, `YAML: ${f.parseError}`);
      continue;
    }
    const r = questionSchema.safeParse(f.data);
    if (!r.success) {
      for (const i of r.error.issues) err(f.path, `${i.path.join(".") || "item"}: ${i.message}`);
      continue;
    }
    const q = r.data;
    checkId(q.id, f.path);
    if (q.exam !== exam.code) err(f.path, `exam is ${q.exam}, expected ${exam.code}`);
    if (!q.id.startsWith(`${exam.idPrefix}-${q.domain}-`)) err(f.path, `id must start with ${exam.idPrefix}-${q.domain}-`);
    if (!f.path.startsWith(`${q.domain}/`)) err(f.path, `file must be in the ${q.domain}/ folder`);
    if (!exam.questionTypes.includes(q.type)) err(f.path, `type ${q.type} is not used by ${exam.code}`);
    if (!tasksByDomain.get(q.domain)?.has(q.task)) err(f.path, `task ${q.task} is not in ${q.domain}`);
    if (!bulletById.has(q.bullet)) err(f.path, `bullet ${q.bullet} is not in the coverage file`);
    if (q.examGuideVersion !== exam.examGuideVersion)
      warn(f.path, `written for guide ${q.examGuideVersion}; current is ${exam.examGuideVersion} (recheck)`);
    checkServices(q.services, f.path);
    checkCompares(q.compares, q.services, f.path);
    questions.push(q);
  }

  // ---- Cards
  const cards: Card[] = [];
  for (const f of input.cards) {
    if (f.parseError) {
      err(f.path, `YAML: ${f.parseError}`);
      continue;
    }
    const r = cardSchema.safeParse(f.data);
    if (!r.success) {
      for (const i of r.error.issues) err(f.path, `${i.path.join(".") || "item"}: ${i.message}`);
      continue;
    }
    const c = r.data;
    checkId(c.id, f.path);
    const [deckExam, deckDomain] = c.deck.split("/");
    if (deckExam !== exam.code) err(f.path, `deck exam is ${deckExam}, expected ${exam.code}`);
    if (!tasksByDomain.has(deckDomain!)) err(f.path, `deck domain ${deckDomain} is not in ${exam.code}`);
    if (c.bullet && !bulletById.has(c.bullet)) err(f.path, `bullet ${c.bullet} is not in the coverage file`);
    checkServices(c.services, f.path);
    checkCompares(c.compares, c.services, f.path);
    cards.push(c);
  }

  // ---- Near-duplicates inside the bank (retired items excluded)
  const live = questions.filter((q) => q.status !== "retired");
  const prints = live.map((q) => fingerprint(questionText(q.stem, q.options.map((o) => o.text))));
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const ab = compare(prints[i]!, prints[j]!);
      const ba = compare(prints[j]!, prints[i]!);
      const s = ab.score >= ba.score ? ab : ba;
      const v = verdict({ ...s, containment: Math.max(ab.containment, ba.containment) }, NEAR_DUPLICATE);
      const msg = `near-duplicate of ${live[j]!.id} (similarity ${s.score.toFixed(2)})`;
      if (v === "reject") err(live[i]!.id, msg);
      else if (v === "review") warn(live[i]!.id, msg);
    }
  }
  const liveCards = cards.filter((c) => c.status !== "retired");
  const cardPrints = liveCards.map((c) => fingerprint(`${c.front} ${c.back}`));
  for (let i = 0; i < liveCards.length; i++) {
    for (let j = i + 1; j < liveCards.length; j++) {
      const s = compare(cardPrints[i]!, cardPrints[j]!);
      if (verdict(s, NEAR_DUPLICATE) === "reject")
        err(liveCards[i]!.id, `near-duplicate of card ${liveCards[j]!.id} (similarity ${s.score.toFixed(2)})`);
    }
  }

  // ---- Coverage per bullet
  const published = live.filter((q) => q.status === "published");
  const bullets: BulletCount[] = coverage.bullets.map((b) => ({
    id: b.id,
    target: b.targetQuestions,
    active: live.filter((q) => q.bullet === b.id).length,
    published: published.filter((q) => q.bullet === b.id).length,
  }));
  // Owner rule 2026-12-10: per topic, card target = question target, and neither count may pass the cap.
  const cap = exam.maxPerBullet;
  for (const b of coverage.bullets) {
    if (b.targetQuestions > cap || b.targetCards > cap) err(b.id, `targets ${b.targetQuestions} questions / ${b.targetCards} cards exceed the cap of ${cap} per topic`);
    if (b.targetQuestions !== b.targetCards) err(b.id, `question target ${b.targetQuestions} and card target ${b.targetCards} must match`);
    const qn = live.filter((q) => q.bullet === b.id).length;
    const cn = liveCards.filter((c) => c.bullet === b.id).length;
    if (qn > cap) err(b.id, `has ${qn} questions, cap is ${cap} per topic`);
    if (cn > cap) err(b.id, `has ${cn} cards, cap is ${cap} per topic`);
  }
  const short = bullets.filter((b) => b.published < b.target);
  if (short.length) gate(exam.coverageFile, `${short.length} of ${bullets.length} bullets are under their published question minimum`);
  if (opts.launch) for (const b of short) err(b.id, `has ${b.published} published questions, needs ${b.target}`);

  const pubCards = liveCards.filter((c) => c.status === "published");
  const cardShort = coverage.bullets.filter((b) => pubCards.filter((c) => c.bullet === b.id).length < b.targetCards);
  if (cardShort.length) gate(exam.coverageFile, `${cardShort.length} bullets are under their published concept-card minimum`);
  const unmatched = bullets.filter((b) => pubCards.filter((c) => c.bullet === b.id).length !== b.published);
  if (unmatched.length) gate(exam.coverageFile, `${unmatched.length} bullets have different numbers of published questions and cards`);
  if (opts.launch) for (const b of unmatched) err(b.id, `has ${b.published} published questions but ${pubCards.filter((c) => c.bullet === b.id).length} published cards`);

  // Owner rule 2026-12-12: scenario cards list the other ways too, simplest first (decision 0018).
  const noAlts = pubCards.filter((c) => c.type === "scenario" && !c.alternatives.length);
  if (noAlts.length) gate("cards", `${noAlts.length} published scenario cards have no alternatives: ${noAlts.map((c) => c.id).join(", ")}`);

  const usedServices = new Set([...published.flatMap((q) => q.services), ...pubCards.flatMap((c) => c.services)]);
  // Decision 0023: a service whose AWS status is do-not-recommend (end of support, closed to new customers)
  // is never the right answer, so it needs no content of its own.
  const retiredService = (notes: string) => /STATUS: do-not-recommend/.test(notes);
  const unusedServices = [...coverage.inScope.entries()]
    .filter(([s, v]) => !usedServices.has(s) && !retiredService(v.notes))
    .map(([s]) => s);
  if (unusedServices.length) gate(exam.coverageFile, `${unusedServices.length} in-scope services have no published question or card`);

  // ---- Confusable groups: each needs a published comparison card and question
  const groupCounts: GroupCount[] = groups.map((g) => ({
    id: g.id,
    cards: pubCards.filter((c) => c.compares.includes(g.id)).length,
    questions: published.filter((q) => q.compares.includes(g.id)).length,
  }));
  const noCard = groupCounts.filter((g) => g.cards === 0);
  const noQuestion = groupCounts.filter((g) => g.questions === 0);
  if (noCard.length) gate(groupsFile, `${noCard.length} of ${groups.length} confusable groups have no published comparison card: ${noCard.map((g) => g.id).join(", ")}`);
  if (noQuestion.length) gate(groupsFile, `${noQuestion.length} of ${groups.length} confusable groups have no published comparison question: ${noQuestion.map((g) => g.id).join(", ")}`);

  // ---- Mock exam domain mix
  const quota = domainQuota(exam);
  for (const d of exam.domains) {
    const share = quota.get(d.id)! / exam.questionCount;
    if (Math.abs(share - d.weight) * exam.questionCount > 1) err("mock", `${d.id} quota ${quota.get(d.id)} is off its ${d.weight} weight`);
  }
  const mock = assembleMock(exam, published);
  if (!mock.ok) {
    const parts = [...mock.shortfall].map(([d, n]) => `${d} short by ${n}`).join(", ");
    gate("mock", `cannot assemble a full ${exam.questionCount}-question mock from published items: ${parts}`);
  }

  // ---- Difficulty mix per domain (only meaningful with enough items)
  for (const d of exam.domains) {
    const items = live.filter((q) => q.domain === d.id);
    if (items.length < 10) continue;
    for (const [level, want] of Object.entries(DIFFICULTY_MIX)) {
      const got = items.filter((q) => q.difficulty === Number(level)).length / items.length;
      if (Math.abs(got - want) > MIX_TOLERANCE)
        gate(d.id, `difficulty ${level} is ${(got * 100).toFixed(0)}% of ${items.length} items, target ${want * 100}% ±${MIX_TOLERANCE * 100}`);
    }
  }

  const byDomain = Object.fromEntries(
    exam.domains.map((d) => [
      d.id,
      {
        active: live.filter((q) => q.domain === d.id).length,
        published: published.filter((q) => q.domain === d.id).length,
        quota: quota.get(d.id)!,
      },
    ]),
  );
  const byStatus: Record<string, number> = {};
  for (const q of questions) byStatus[q.status] = (byStatus[q.status] ?? 0) + 1;

  return { findings, questions, cards, bullets, byDomain, byStatus, groups: groupCounts };
}
