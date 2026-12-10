import { describe, expect, it } from "vitest";
import { compare, fingerprint, normalize, verdict, NEAR_COPY } from "../../scripts/content/similarity.ts";

const a = "A company stores invoices in a bucket and must keep each object unchanged for seven years to meet an audit rule.";

describe("similarity", () => {
  it("normalises case and punctuation", () => expect(normalize("Hello, World!  S3’s")).toBe("hello world s3's"));
  it("scores identical text as 1", () => expect(compare(fingerprint(a), fingerprint(a)).score).toBeCloseTo(1));
  it("scores a light reword high", () => {
    const b = "A business stores invoices in a bucket and must keep every object unchanged for seven years to meet an audit rule.";
    expect(verdict(compare(fingerprint(b), fingerprint(a)), NEAR_COPY)).toBe("reject");
  });
  it("scores an unrelated text low", () => {
    const c = "Which routing policy sends users to the Region with the lowest network latency for them?";
    expect(verdict(compare(fingerprint(c), fingerprint(a)), NEAR_COPY)).toBe("ok");
  });
  it("rejects on copied phrasing even when the mean is low", () =>
    expect(verdict({ containment: 0.3, cosine: 0.1, score: 0.2 }, NEAR_COPY)).toBe("reject"));
  it("sends borderline scores to review", () => expect(verdict({ containment: 0.1, cosine: 0.62, score: 0.36 }, NEAR_COPY)).toBe("review"));
});
