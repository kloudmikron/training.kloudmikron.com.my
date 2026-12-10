import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { loadCoverage, parseCsv } from "../../scripts/content/coverage.ts";
import { coverage } from "./fixtures.ts";

describe("CSV parser", () => {
  it("handles BOM, quotes, doubled quotes and CRLF", () =>
    expect(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n')).toEqual([["a", "b"], ["x, y", 'say "hi"']]));
});

describe("coverage", () => {
  it("numbers bullets per task and kind", () => {
    expect(coverage.bullets.map((b) => b.id)).toEqual(["1.1.k1", "1.1.s1", "2.1.k1"]);
    expect(coverage.bullets[1]!.services).toEqual(["AWS KMS", "Amazon S3"]);
    expect(coverage.outOfScope.has("Amazon Lightsail")).toBe(true);
  });

  it("loads the real SAA-C03 file: 189 bullets with unique ids", () => {
    const real = loadCoverage(fileURLToPath(new URL("../../content/coverage/saa-c03-coverage.csv", import.meta.url)));
    expect(real.bullets).toHaveLength(189);
    expect(new Set(real.bullets.map((b) => b.id)).size).toBe(189);
    const perDomain = (d: string) => real.bullets.filter((b) => b.domain === d).length;
    expect([perDomain("d1"), perDomain("d2"), perDomain("d3"), perDomain("d4")]).toEqual([32, 43, 50, 64]);
    expect(real.inScope.size).toBeGreaterThan(100);
    expect(real.outOfScope.size).toBeGreaterThan(20);
  });
});
