import { describe, expect, it } from "vitest";
import { runChecks } from "../../scripts/content/checks.ts";
import { parseCoverage } from "../../scripts/content/coverage.ts";
import { coverage, exam, file, question } from "./fixtures.ts";

const run = (questions: ReturnType<typeof file>[], launch = false) =>
  runChecks({ exam, coverage, questions, cards: [] }, { launch });
const errs = (r: ReturnType<typeof run>) => r.findings.filter((f) => f.level === "error").map((f) => `${f.where}: ${f.message}`);

describe("content checks", () => {
  it("an empty bank has no errors outside launch mode", () => expect(errs(run([]))).toEqual([]));

  it("an empty bank fails the launch gate on minimums and mock assembly", () => {
    const e = errs(run([], true)).join("\n");
    expect(e).toMatch(/under their published question minimum/);
    expect(e).toMatch(/cannot assemble a full 10-question mock/);
    expect(e).toMatch(/in-scope services have no published/);
  });

  it("does not ask for content on a do-not-recommend service (decision 0023)", () => {
    const cov = parseCoverage(
      "﻿domain_id,domain_name,domain_weight,task_id,task_statement,bullet_type,bullet_text,services,target_questions,target_cards,notes\r\n" +
        "d1,One,1,1.1,Task,knowledge,Bucket policies,Amazon S3,1,1,\r\n" +
        ",,,,,service,Amazon S3,Amazon S3,0,0,\r\n" +
        ",,,,,service,AWS Proton,AWS Proton,0,0,In scope. STATUS: do-not-recommend (end of support).\r\n",
    );
    const msgs = runChecks({ exam, coverage: cov, questions: [], cards: [] }).findings.map((f) => f.message).join("\n");
    expect(msgs).toMatch(/1 in-scope services have no published/);
  });

  it("flags duplicate ids and wrong file names", () => {
    const q = question();
    const e = errs(run([file(q), { path: "d1/other.yaml", data: q }])).join("\n");
    expect(e).toMatch(/is also used by/);
    expect(e).toMatch(/file name must be/);
  });

  it("flags unknown bullets and out-of-scope services", () => {
    const e = errs(run([file(question({ bullet: "1.1.k9", services: ["Amazon Lightsail"] }))])).join("\n");
    expect(e).toMatch(/bullet 1.1.k9 is not in the coverage file/);
    expect(e).toMatch(/out of scope/);
  });

  it("flags near-duplicate questions", () => {
    const a = question();
    const b = question({ stem: a.stem, options: a.options });
    expect(errs(run([file(a), file(b)])).join("\n")).toMatch(/near-duplicate/);
  });

  it("counts published items per bullet", () => {
    const pub = { status: "published", reviewer: "verity", reviewedAt: "2026-12-11" };
    const r = run([file(question(pub)), file(question(pub)), file(question())]);
    expect(r.bullets.find((b) => b.id === "1.1.k1")).toMatchObject({ target: 2, active: 3, published: 2 });
    expect(r.byStatus).toEqual({ published: 2, draft: 1 });
  });

  it("caps questions per topic at maxPerBullet", () => {
    const four = [1, 2, 3, 4].map(() => file(question()));
    expect(errs(run(four)).join("\n")).toMatch(/1.1.k1: has 4 questions, cap is 3 per topic/);
    // Fixture questions are identical, so ignore near-duplicate errors here; only the cap matters.
    expect(errs(run(four.slice(0, 3))).filter((e) => /cap is/.test(e))).toEqual([]);
  });

  it("requires matching question and card targets within the cap", () => {
    const bad = parseCoverage(
      "domain_id,domain_name,domain_weight,task_id,task_statement,bullet_type,bullet_text,services,target_questions,target_cards,notes\n" +
        "d1,One,0.6,1.1,Task,knowledge,A,Amazon S3,2,1,\nd1,One,0.6,1.1,Task,knowledge,B,Amazon S3,4,4,\n",
    );
    const e = errs(runChecks({ exam, coverage: bad, questions: [], cards: [] }, { launch: false })).join("\n");
    expect(e).toMatch(/1.1.k1: question target 2 and card target 1 must match/);
    expect(e).toMatch(/1.1.k2: targets 4 questions \/ 4 cards exceed the cap of 3/);
  });

  it("launch gate needs as many published cards as published questions per topic", () => {
    const pub = { status: "published", reviewer: "verity", reviewedAt: "2026-12-11" };
    expect(errs(run([file(question(pub))], true)).join("\n")).toMatch(/1.1.k1: has 1 published questions but 0 published cards/);
  });
});
