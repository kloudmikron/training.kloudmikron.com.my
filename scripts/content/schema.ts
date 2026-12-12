import { z } from "zod";

/** Source links must be public AWS pages (spec §7.1, hard rule 4). */
const AWS_SOURCE = /^https:\/\/(docs\.aws\.amazon\.com|aws\.amazon\.com|d1\.awsstatic\.com|repost\.aws)\//;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const sourceUrl = z
  .string()
  .regex(AWS_SOURCE, "source must be an https link on docs.aws.amazon.com, aws.amazon.com, d1.awsstatic.com or repost.aws");

const isoDate = z.string().regex(ISO_DATE, "date must be YYYY-MM-DD");
/** YAML turns bare dates into Date objects; accept both and normalise to a string. */
const dateLike = z.preprocess((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v), isoDate);

export const domainSchema = z.object({
  id: z.string().regex(/^d\d+$/),
  name: z.string().min(1),
  weight: z.number().gt(0).lte(1),
  tasks: z.array(z.string().regex(/^\d+\.\d+$/)).min(1),
});

export const examSchema = z
  .object({
    code: z.string().regex(/^[A-Z]{3}-[A-Z]\d{2}$/),
    name: z.string().min(1),
    level: z.enum(["foundational", "associate", "professional", "specialty"]),
    status: z.enum(["active", "retiring", "retired"]),
    questionCount: z.number().int().positive(),
    scoredCount: z.number().int().positive(),
    durationMinutes: z.number().int().positive(),
    passingScaledScore: z.number().int(),
    scaleMin: z.number().int(),
    scaleMax: z.number().int(),
    questionTypes: z.array(z.enum(["single", "multi", "ordering", "matching", "case_study"])).min(1),
    domains: z.array(domainSchema).min(1),
    examGuideVersion: z.string().min(1),
    examGuideUrl: sourceUrl,
    verifiedOn: isoDate,
    coverageFile: z.string().min(1),
    /** Optional list of confusable service groups (decision 0013). */
    confusablesFile: z.string().min(1).optional(),
    questionDir: z.string().min(1),
    cardDir: z.string().min(1),
    idPrefix: z.string().regex(/^[a-z]+$/),
    /** Owner cap on questions and on cards per coverage topic (3 for now, 5 later). */
    maxPerBullet: z.number().int().min(1).max(10),
  })
  .superRefine((e, ctx) => {
    const sum = e.domains.reduce((s, d) => s + d.weight, 0);
    if (Math.abs(sum - 1) > 0.001) ctx.addIssue({ code: "custom", message: `domain weights sum to ${sum}, not 1` });
    if (e.scoredCount > e.questionCount) ctx.addIssue({ code: "custom", message: "scoredCount > questionCount" });
    if (!(e.scaleMin < e.passingScaledScore && e.passingScaledScore <= e.scaleMax))
      ctx.addIssue({ code: "custom", message: "passingScaledScore outside the scale" });
  });

export const statusSchema = z.enum(["draft", "reviewed", "published", "retired"]);

const optionId = z.string().regex(/^[a-z]$/, "option id must be one lowercase letter");

export const questionSchema = z
  .object({
    id: z.string().regex(/^[a-z]+-d\d+-\d{4}$/, "id must look like saa-d1-0001"),
    exam: z.string(),
    domain: z.string().regex(/^d\d+$/),
    task: z.string().regex(/^\d+\.\d+$/),
    /** Coverage bullet id, e.g. "1.2.k3" (task, k=knowledge / s=skill, position). */
    bullet: z.string().regex(/^\d+\.\d+\.[ks]\d+$/, 'bullet must look like "1.2.k3"'),
    services: z.array(z.string().min(1)).min(1),
    difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    type: z.enum(["single", "multi", "ordering", "matching", "case_study"]),
    caseStudyId: z.string().nullable().default(null),
    stem: z.string().min(20),
    options: z.array(z.object({ id: optionId, text: z.string().min(1) })).min(4),
    correct: z.array(optionId).min(1),
    explanation: z.string().min(20),
    whyWrong: z.record(optionId, z.string().min(5)),
    sources: z.array(sourceUrl).min(1),
    tags: z.array(z.string()).default([]),
    /** Confusable group ids (content/coverage/<exam>-confusables.csv) this item tells apart. */
    compares: z.array(z.string().min(1)).default([]),
    status: statusSchema,
    author: z.string().min(1),
    reviewer: z.string().nullable().default(null),
    createdAt: dateLike,
    reviewedAt: dateLike.nullable().default(null),
    examGuideVersion: z.string().min(1),
  })
  .strict()
  .superRefine((q, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const ids = q.options.map((o) => o.id);
    if (new Set(ids).size !== ids.length) issue("option ids are not unique");
    const texts = q.options.map((o) => o.text.trim().toLowerCase());
    if (new Set(texts).size !== texts.length) issue("two options have the same text");
    for (const c of q.correct) if (!ids.includes(c)) issue(`correct answer "${c}" is not an option`);
    if (new Set(q.correct).size !== q.correct.length) issue("correct answers repeat");

    if (q.type === "single") {
      if (q.correct.length !== 1) issue("single questions need exactly 1 correct answer");
      if (q.options.length !== 4) issue("single questions need exactly 4 options");
    }
    if (q.type === "multi") {
      if (q.correct.length < 2) issue("multi questions need 2 or more correct answers");
      if (q.options.length < 5) issue("multi questions need 5 or more options");
      const words = ["", "", "TWO", "THREE", "FOUR"];
      const n = words[q.correct.length] ?? String(q.correct.length);
      if (!q.stem.includes(`(Select ${n}.)`) && !q.stem.includes(`(Choose ${n}.)`))
        issue(`multi stem must say "(Select ${n}.)" (house style) or "(Choose ${n}.)"`);
    }
    if (q.type === "case_study" && !q.caseStudyId) issue("case_study questions need a caseStudyId");

    // Every wrong option explained, and only wrong options.
    for (const id of ids) {
      const isCorrect = q.correct.includes(id);
      if (!isCorrect && !q.whyWrong[id]) issue(`whyWrong is missing option "${id}"`);
      if (isCorrect && q.whyWrong[id]) issue(`whyWrong explains correct option "${id}"`);
    }
    for (const k of Object.keys(q.whyWrong)) if (!ids.includes(k)) issue(`whyWrong has unknown option "${k}"`);

    // Spec §7.3 banned option wording.
    for (const o of q.options) {
      if (/\b(all|none) of the above\b/i.test(o.text)) issue(`option "${o.id}" uses all/none of the above`);
    }

    if (!q.task.startsWith(`${q.domain.slice(1)}.`)) issue(`task ${q.task} is not in domain ${q.domain}`);
    if (!q.bullet.startsWith(`${q.task}.`)) issue(`bullet ${q.bullet} is not in task ${q.task}`);

    if (q.status === "reviewed" || q.status === "published") {
      if (!q.reviewer) issue(`${q.status} items need a reviewer`);
      if (!q.reviewedAt) issue(`${q.status} items need reviewedAt`);
      if (q.reviewer && q.reviewer === q.author) issue("reviewer must differ from author");
    }
  });

export const cardSchema = z
  .object({
    id: z.string().regex(/^[a-z]+-card-\d{4}$/, "id must look like saa-card-0001"),
    deck: z.string().regex(/^[A-Z]{3}-[A-Z]\d{2}\/d\d+\/.+$/, "deck must look like SAA-C03/d1/KMS"),
    /** Concept cards name their coverage bullet; service cards leave it null. */
    bullet: z.string().regex(/^\d+\.\d+\.[ks]\d+$/).nullable().default(null),
    type: z.enum(["basic", "cloze", "scenario"]),
    front: z.string().min(5),
    back: z.string().min(1),
    hint: z.string().nullable().default(null),
    services: z.array(z.string().min(1)).min(1),
    sources: z.array(sourceUrl).min(1),
    /** Scenario cards: other workable ways besides `back`, ordered simplest to most complex (owner rule, decision 0018). */
    alternatives: z.array(z.object({ answer: z.string().min(1), note: z.string().min(1), source: sourceUrl }).strict()).default([]),
    /** Confusable group ids (content/coverage/<exam>-confusables.csv) this item tells apart. */
    compares: z.array(z.string().min(1)).default([]),
    status: statusSchema,
    author: z.string().min(1).default("agent"),
    reviewer: z.string().nullable().default(null),
    createdAt: dateLike.optional(),
    reviewedAt: dateLike.nullable().default(null),
  })
  .strict()
  .superRefine((c, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (c.alternatives.length && c.type !== "scenario") issue("only scenario cards have alternatives");
    if (c.type === "cloze" && !/\{\{c\d+::[^}]+\}\}/.test(c.front)) issue("cloze cards need {{c1::...}} in front");
    if (c.status === "reviewed" || c.status === "published") {
      if (!c.reviewer) issue(`${c.status} cards need a reviewer`);
      if (c.reviewer && c.reviewer === c.author) issue("reviewer must differ from author");
    }
  });

export type Exam = z.infer<typeof examSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Card = z.infer<typeof cardSchema>;
