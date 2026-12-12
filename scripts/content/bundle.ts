/**
 * npm run content:bundle — writes src/shared/cards.generated.json from published cards and
 * src/worker/questions.generated.json from published questions.
 * Only `published` items ship (hard rule 4). content:check fails when either file is stale.
 * The question bundle holds answers, so only the Worker imports it (spec §8 answer security).
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { readYamlDir } from "./bank.ts";
import { cardSchema, examSchema, questionSchema } from "./schema.ts";
import type { CardBundle } from "../../src/shared/cards.ts";
import type { QuestionBundle } from "../../src/worker/questions.ts";

export const root = resolve(import.meta.dirname, "../..");
export const BUNDLE_PATH = join(root, "src/shared/cards.generated.json");
export const QUESTION_BUNDLE_PATH = join(root, "src/worker/questions.generated.json");

export function buildBundle(): CardBundle {
  const bundle: CardBundle = { exams: [], cards: [] };
  for (const file of readdirSync(join(root, "content/exams")).filter((f) => f.endsWith(".json")).sort()) {
    const exam = examSchema.parse(JSON.parse(readFileSync(join(root, "content/exams", file), "utf8")));
    if (exam.status !== "active") continue;
    bundle.exams.push({ code: exam.code, name: exam.name, domains: exam.domains.map((d) => ({ id: d.id, name: d.name })) });
    for (const raw of readYamlDir(join(root, exam.cardDir))) {
      const parsed = cardSchema.safeParse(raw.data);
      if (!parsed.success || parsed.data.status !== "published") continue;
      const c = parsed.data;
      const domain = c.deck.split("/")[1] ?? "";
      bundle.cards.push({ id: c.id, exam: exam.code, domain, services: c.services, type: c.type, front: c.front, back: c.back, hint: c.hint ?? null, sources: c.sources, alternatives: c.alternatives });
    }
  }
  bundle.cards.sort((a, b) => a.id.localeCompare(b.id));
  return bundle;
}

/** Published single and multi questions of active exams, with the exam settings the engine needs. */
export function buildQuestionBundle(): QuestionBundle {
  const bundle: QuestionBundle = { exams: [], questions: [] };
  for (const file of readdirSync(join(root, "content/exams")).filter((f) => f.endsWith(".json")).sort()) {
    const exam = examSchema.parse(JSON.parse(readFileSync(join(root, "content/exams", file), "utf8")));
    if (exam.status !== "active") continue;
    const { code, name, questionCount, durationMinutes, passingScaledScore, scaleMin, scaleMax } = exam;
    bundle.exams.push({ code, name, questionCount, durationMinutes, passingScaledScore, scaleMin, scaleMax, domains: exam.domains.map((d) => ({ id: d.id, name: d.name, weight: d.weight })) });
    for (const raw of readYamlDir(join(root, exam.questionDir))) {
      const parsed = questionSchema.safeParse(raw.data);
      if (!parsed.success || parsed.data.status !== "published") continue;
      const q = parsed.data;
      if (q.type !== "single" && q.type !== "multi") continue;
      bundle.questions.push({
        id: q.id,
        exam: code,
        domain: q.domain,
        task: q.task,
        services: q.services,
        type: q.type,
        stem: q.stem,
        options: q.options,
        correct: q.correct,
        explanation: q.explanation,
        whyWrong: q.whyWrong,
        sources: q.sources,
      });
    }
  }
  bundle.questions.sort((a, b) => a.id.localeCompare(b.id));
  return bundle;
}

export const serialize = (b: CardBundle | QuestionBundle) => JSON.stringify(b, null, 1) + "\n";

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const b = buildBundle();
  writeFileSync(BUNDLE_PATH, serialize(b));
  console.log(`wrote ${b.cards.length} published cards for ${b.exams.map((e) => e.code).join(", ")}`);
  const q = buildQuestionBundle();
  writeFileSync(QUESTION_BUNDLE_PATH, serialize(q));
  console.log(`wrote ${q.questions.length} published questions for ${q.exams.map((e) => e.code).join(", ")}`);
}
