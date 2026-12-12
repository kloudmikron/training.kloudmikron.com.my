import { describe, expect, it } from "vitest";
import { cardSchema, examSchema, questionSchema } from "../../scripts/content/schema.ts";
import { question } from "./fixtures.ts";
import { readFileSync } from "node:fs";

const errors = (q: unknown) => {
  const r = questionSchema.safeParse(q);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("question schema", () => {
  it("accepts a valid single-answer draft", () => expect(errors(question())).toEqual([]));

  it("parses YAML Date objects as ISO dates", () => {
    const r = questionSchema.parse(question({ createdAt: new Date("2026-12-10") }));
    expect(r.createdAt).toBe("2026-12-10");
  });

  it("rejects single with two correct answers", () =>
    expect(errors(question({ correct: ["a", "b"], whyWrong: { c: "x wrong", d: "x wrong" } }))).toContain(
      "single questions need exactly 1 correct answer",
    ));

  it("requires (Choose TWO.) on multi stems", () => {
    const q = question({
      type: "multi",
      options: ["a", "b", "c", "d", "e"].map((id) => ({ id, text: `Opt ${id}` })),
      correct: ["a", "b"],
      whyWrong: { c: "wrong c", d: "wrong d", e: "wrong e" },
    });
    expect(errors(q)).toContain('multi stem must say "(Select TWO.)" (house style) or "(Choose TWO.)"');
    expect(errors({ ...q, stem: `${q.stem as string} (Select TWO.)` })).toEqual([]);
    expect(errors({ ...q, stem: `${q.stem as string} (Choose TWO.)` })).toEqual([]);
    expect(errors({ ...q, stem: `${q.stem as string} (Select THREE.)` }).length).toBeGreaterThan(0);
  });

  it("needs whyWrong for every wrong option and none for correct ones", () => {
    expect(errors(question({ whyWrong: { a: "wrong a", c: "wrong c" } }))).toContain('whyWrong is missing option "d"');
    expect(errors(question({ whyWrong: { a: "w a", b: "w b", c: "w c", d: "w d" } }))).toContain('whyWrong explains correct option "b"');
  });

  it("rejects non-AWS sources and empty sources", () => {
    expect(errors(question({ sources: ["https://example.com/x"] })).join()).toMatch(/source must be/);
    expect(errors(question({ sources: [] })).length).toBeGreaterThan(0);
  });

  it("bans all/none of the above", () =>
    expect(errors(question({ options: [{ id: "a", text: "None of the above" }, { id: "b", text: "B" }, { id: "c", text: "C" }, { id: "d", text: "D" }] }))).toContain(
      'option "a" uses all/none of the above',
    ));

  it("requires a different reviewer for reviewed/published", () => {
    expect(errors(question({ status: "published" }))).toContain("published items need a reviewer");
    expect(errors(question({ status: "published", reviewer: "agent", reviewedAt: "2026-12-11" }))).toContain("reviewer must differ from author");
    expect(errors(question({ status: "published", reviewer: "verity", reviewedAt: "2026-12-11" }))).toEqual([]);
  });

  it("keeps task and bullet inside the domain", () => {
    expect(errors(question({ task: "2.1" }))).toContain("task 2.1 is not in domain d1");
    expect(errors(question({ bullet: "1.2.k1" }))).toContain("bullet 1.2.k1 is not in task 1.1");
  });

  it("rejects unknown fields", () => expect(errors(question({ answer: ["b"] })).length).toBeGreaterThan(0));
});

describe("card schema", () => {
  const card = {
    id: "saa-card-0001",
    deck: "SAA-C03/d1/AWS KMS",
    type: "cloze",
    front: "AWS KMS keys {{c1::never leave}} the service unencrypted.",
    back: "never leave",
    services: ["AWS KMS"],
    sources: ["https://docs.aws.amazon.com/kms/latest/developerguide/overview.html"],
    status: "draft",
  };
  it("accepts a valid cloze card", () => expect(cardSchema.safeParse(card).success).toBe(true));
  it("needs a cloze marker on cloze cards", () => expect(cardSchema.safeParse({ ...card, front: "No marker here" }).success).toBe(false));
});

describe("SAA-C03 exam config", () => {
  it("is valid and weights sum to 1", () => {
    const raw = JSON.parse(readFileSync(new URL("../../content/exams/saa-c03.json", import.meta.url), "utf8"));
    const r = examSchema.safeParse(raw);
    expect(r.success).toBe(true);
    expect(raw.examGuideVersion).toBe("1.1");
  });
});

describe("scenario card alternatives (decision 0018)", () => {
  const base = { id: "saa-card-0002", deck: "SAA-C03/d2/Amazon CloudWatch", type: "scenario", front: "Need → which feature?", back: "Feature.", services: ["Amazon CloudWatch"], sources: ["https://docs.aws.amazon.com/x.html"], status: "draft" };
  const alt = { answer: "Other way", note: "Simpler, fewer features.", source: "https://docs.aws.amazon.com/y.html" };
  it("accepts alternatives on a scenario card", () => expect(cardSchema.safeParse({ ...base, alternatives: [alt] }).success).toBe(true));
  it("rejects alternatives on other card types", () => expect(cardSchema.safeParse({ ...base, type: "basic", alternatives: [alt] }).success).toBe(false));
  it("needs an AWS source on each alternative", () => expect(cardSchema.safeParse({ ...base, alternatives: [{ ...alt, source: "https://example.com" }] }).success).toBe(false));
});
