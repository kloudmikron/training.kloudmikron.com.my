/**
 * Hard rules 2 and 3: the disclaimer exists word for word, scores are labelled
 * "Estimated", and no UI text or content claims affiliation, a pass guarantee,
 * official score prediction or real exam questions.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));
const DISCLAIMER =
  "Independent study tool. Not affiliated with, endorsed by or sponsored by Amazon Web Services. AWS and related marks are trademarks of Amazon.com, Inc. or its affiliates.";

function files(dir: string, ext: RegExp): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names.flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p, ext) : ext.test(n) ? [p] : [];
  });
}

function flatten(obj: unknown, prefix = ""): [string, string][] {
  if (typeof obj === "string") return [[prefix, obj]];
  if (obj && typeof obj === "object") return Object.entries(obj).flatMap(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k));
  return [];
}

/** Claims that must never appear anywhere users can read. */
const CLAIMS: [string, RegExp][] = [
  ["affiliation", /\b(endorsed|approved|sponsored|certified|authori[sz]ed) by (aws|amazon)\b(?! web services\. aws and related marks)/i],
  ["official partner", /\bofficial (aws )?(partner|practice|study) /i],
  ["real exam questions", /\b(real|actual|leaked|official) exam questions\b/i],
  ["dumps", /\b(exam|brain|question|test)[ -]?dumps?\b/i],
  ["score prediction", /\b(predicts?|predicted) your (official )?(exam )?score\b/i],
];
/** UI strings only: technical content may say "SQS FIFO guarantees ordering". */
const UI_ONLY: [string, RegExp][] = [["pass guarantee", /\bguarantee[sd]?\b/i]];

const i18n = files(join(root, "src/web/i18n"), /\.json$/).map((f) => ({ f, strings: flatten(JSON.parse(readFileSync(f, "utf8"))) }));

describe("legal copy", () => {
  it("has the disclaimer word for word in every UI language", () => {
    expect(i18n.length).toBeGreaterThan(0);
    for (const { f, strings } of i18n) {
      const d = strings.find(([k]) => k === "legal.disclaimer");
      if (f.endsWith("en.json")) expect(d?.[1]).toBe(DISCLAIMER);
      else expect(d, `${f} needs legal.disclaimer`).toBeDefined();
    }
  });

  it("labels every scaled score and pass mark as Estimated", () => {
    for (const { f, strings } of i18n)
      for (const [k, v] of strings)
        if (/scaled|passMark|scaledScore/i.test(k) && !/Help$/.test(k) && f.endsWith("en.json")) expect(v, k).toMatch(/^Estimated\b/);
  });

  it("makes no affiliation, guarantee or prediction claims in UI strings", () => {
    for (const { strings } of i18n)
      for (const [k, v] of strings) {
        if (k.startsWith("legal.")) continue; // the legal lines state the negatives on purpose
        for (const [name, re] of [...CLAIMS, ...UI_ONLY]) expect(re.test(v), `${k}: ${name}`).toBe(false);
      }
  });

  it("makes no such claims in questions, cards or the README", () => {
    const docs = [...files(join(root, "content/questions"), /\.ya?ml$/), ...files(join(root, "content/cards"), /\.ya?ml$/), join(root, "README.md")];
    for (const f of docs) {
      const text = readFileSync(f, "utf8").replace(DISCLAIMER, "");
      for (const [name, re] of CLAIMS) expect(re.test(text), `${f}: ${name}`).toBe(false);
    }
  });

  it("shows the disclaimer in the README", () => expect(readFileSync(join(root, "README.md"), "utf8")).toContain(DISCLAIMER));
});

describe("brand word", () => {
  it("UI text writes kloudmikron in lowercase only", () => {
    const text = readFileSync(join(root, "src/web/i18n/en.json"), "utf8") + readFileSync(join(root, "index.html"), "utf8");
    const wrong = text.match(/kloud\s*mikron/gi)?.filter((w) => w !== "kloudmikron") ?? [];
    expect(wrong).toEqual([]);
  });
});
