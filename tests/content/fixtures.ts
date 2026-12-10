/** Made-up test fixtures. Not exam content; never published. */
import type { Exam } from "../../scripts/content/schema.ts";
import { parseCoverage } from "../../scripts/content/coverage.ts";

export const exam: Exam = {
  code: "SAA-C03",
  name: "Test exam",
  level: "associate",
  status: "active",
  questionCount: 10,
  scoredCount: 8,
  durationMinutes: 30,
  passingScaledScore: 720,
  scaleMin: 100,
  scaleMax: 1000,
  questionTypes: ["single", "multi"],
  domains: [
    { id: "d1", name: "One", weight: 0.6, tasks: ["1.1"] },
    { id: "d2", name: "Two", weight: 0.4, tasks: ["2.1"] },
  ],
  maxPerBullet: 3,
  examGuideVersion: "1.1",
  examGuideUrl: "https://docs.aws.amazon.com/example",
  verifiedOn: "2026-12-10",
  coverageFile: "coverage.csv",
  questionDir: "q",
  cardDir: "c",
  idPrefix: "saa",
};

export const coverage = parseCoverage(
  "\uFEFFdomain_id,domain_name,domain_weight,task_id,task_statement,bullet_type,bullet_text,services,target_questions,target_cards,notes\r\n" +
    "d1,One,0.6,1.1,Task,knowledge,Bucket policies,Amazon S3,2,2,\r\n" +
    'd1,One,0.6,1.1,Task,skill,"Encrypting data, at rest",AWS KMS; Amazon S3,2,2,"a, b"\r\n' +
    "d2,Two,0.4,2.1,Task,knowledge,Queues,Amazon SQS,2,2,\r\n" +
    ",,,,,service,Amazon S3,Amazon S3,0,3,\r\n" +
    ",,,,,service,AWS KMS,AWS KMS,0,1,\r\n" +
    ",,,,,service,Amazon SQS,Amazon SQS,0,1,\r\n" +
    ",,,,,out_of_scope_service,Amazon Lightsail,Compute,0,0,\r\n",
);

let n = 0;
export function question(over: Record<string, unknown> = {}): Record<string, unknown> {
  n++;
  return {
    id: `saa-d1-${String(n).padStart(4, "0")}`,
    exam: "SAA-C03",
    domain: "d1",
    task: "1.1",
    bullet: "1.1.k1",
    services: ["Amazon S3"],
    difficulty: 2,
    type: "single",
    stem: `Test stem number ${n} about granting a partner account read access to one prefix in a bucket without making it public.`,
    options: [
      { id: "a", text: `Option alpha ${n}` },
      { id: "b", text: `Option bravo ${n}` },
      { id: "c", text: `Option charlie ${n}` },
      { id: "d", text: `Option delta ${n}` },
    ],
    correct: ["b"],
    explanation: "Explanation text long enough to pass the minimum.",
    whyWrong: { a: "Wrong because.", c: "Wrong because.", d: "Wrong because." },
    sources: ["https://docs.aws.amazon.com/AmazonS3/latest/userguide/example.html"],
    tags: [],
    status: "draft",
    author: "agent",
    reviewer: null,
    createdAt: "2026-12-10",
    reviewedAt: null,
    examGuideVersion: "1.1",
    ...over,
  };
}

export const file = (q: Record<string, unknown>, dir = q.domain as string) => ({ path: `${dir}/${q.id}.yaml`, data: q });
