import { describe, expect, it } from "vitest";
import { runChecks } from "../../scripts/content/checks.ts";
import { parseConfusables, type ConfusableGroup } from "../../scripts/content/confusables.ts";
import { coverage, exam, file, question } from "./fixtures.ts";

/** Made-up groups over the fixture services. Not exam content. */
const csv =
  "﻿group_id,compares,services,distinction,sources\r\n" +
  'queue-vs-store,SQS; S3,Amazon SQS; Amazon S3,"Messages, not objects",https://docs.aws.amazon.com/example/a.html\r\n' +
  "s3-classes,Standard; Glacier,Amazon S3,Price vs retrieval,https://aws.amazon.com/s3/faqs/; https://docs.aws.amazon.com/example/b.html\r\n";
const groups = parseConfusables(csv);

const pub = { status: "published", reviewer: "verity", reviewedAt: "2026-12-11" };
const card = (over: Record<string, unknown> = {}) => ({
  path: `${over.id}.yaml`,
  data: { deck: "SAA-C03/d1/Amazon S3", bullet: "1.1.k1", type: "basic", front: "Front text", back: "Back", services: ["Amazon S3"], sources: ["https://docs.aws.amazon.com/example/c.html"], author: "agent", ...pub, ...over },
});
const run = (questions: ReturnType<typeof file>[], cards: ReturnType<typeof card>[], g: ConfusableGroup[] = groups, launch = false) =>
  runChecks({ exam: { ...exam, confusablesFile: "confusables.csv" }, coverage, questions, cards, confusables: g }, { launch });
const msgs = (r: ReturnType<typeof run>, level: "error" | "warning") =>
  r.findings.filter((f) => f.level === level).map((f) => `${f.where}: ${f.message}`).join("\n");

describe("confusable groups", () => {
  it("parses the CSV with BOM, quotes and semicolon lists", () => {
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ id: "queue-vs-store", compares: ["SQS", "S3"], services: ["Amazon SQS", "Amazon S3"], distinction: "Messages, not objects" });
    expect(groups[1]!.sources).toHaveLength(2);
  });

  it("flags bad group rows", () => {
    const bad: ConfusableGroup[] = [
      { id: "Bad Id", compares: ["one"], services: ["Amazon Lightsail", "Made Up"], distinction: "", sources: ["https://example.com/x"] },
      { id: "dup", compares: ["a", "b"], services: ["Amazon S3"], distinction: "d", sources: [] },
      { id: "dup", compares: ["a", "b"], services: [], distinction: "d", sources: ["https://aws.amazon.com/x/"] },
    ];
    const e = msgs(run([], [], bad), "error");
    for (const m of [/lowercase words/, /at least 2 things/, /out of scope/, /"Made Up" is not a name/, /distinction is empty/, /not an AWS page/, /used twice/, /at least one AWS source/, /services is empty/]) expect(e).toMatch(m);
  });

  it("rejects an unknown compares id and warns when a comparison names too few services", () => {
    const q = question({ compares: ["nope"] });
    const c = card({ id: "saa-card-0001", compares: ["queue-vs-store"] });
    const r = run([file(q)], [c]);
    expect(msgs(r, "error")).toMatch(/compares "nope" is not a confusable group/);
    expect(msgs(r, "warning")).toMatch(/compares "queue-vs-store" but names 1 of its services/);
  });

  it("a one-service group is satisfied by that service", () => {
    const c = card({ id: "saa-card-0002", compares: ["s3-classes"] });
    expect(msgs(run([], [c]), "warning")).not.toMatch(/compares "s3-classes" but names/);
  });

  it("counts published comparison items per group and gates gaps under --launch", () => {
    const both = ["Amazon SQS", "Amazon S3"];
    const q = question({ ...pub, compares: ["queue-vs-store"], services: both });
    const c = card({ id: "saa-card-0003", compares: ["queue-vs-store"], services: both });
    const draft = card({ id: "saa-card-0004", compares: ["s3-classes"], status: "draft", reviewer: null, reviewedAt: null });
    const r = run([file(q)], [c, draft]);
    expect(r.groups).toEqual([
      { id: "queue-vs-store", cards: 1, questions: 1 },
      { id: "s3-classes", cards: 0, questions: 0 },
    ]);
    expect(msgs(r, "warning")).toMatch(/1 of 2 confusable groups have no published comparison card: s3-classes/);
    expect(msgs(run([file(q)], [c, draft], groups, true), "error")).toMatch(/1 of 2 confusable groups have no published comparison question: s3-classes/);
  });

  it("an exam without groups reports none", () => {
    const r = runChecks({ exam, coverage, questions: [], cards: [] });
    expect(r.groups).toEqual([]);
    expect(r.findings.map((f) => f.message).join("\n")).not.toMatch(/confusable/);
  });
});
