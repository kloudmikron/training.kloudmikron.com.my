/**
 * LOCAL ONLY. npm run content:legacy-stats
 * Aggregate format numbers over the legacy SAA-C03 dump bank (D20): lengths and
 * mixes only. No question text is printed or stored. Writes docs/legacy-style-stats.md.
 */
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { legacyDir, loadSaaDump } from "./legacy.ts";

const root = resolve(import.meta.dirname, "../..");
const items = loadSaaDump(legacyDir());

const pct = (n: number) => `${((n / items.length) * 100).toFixed(1)}%`;
const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
};
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

const stems = items.map((i) => i.stemWords);
const opts = items.flatMap((i) => i.optionWords);
const multi = items.filter((i) => i.correctCount > 1);
const optionCounts: Record<number, number> = {};
for (const i of items) optionCounts[i.optionCount] = (optionCounts[i.optionCount] ?? 0) + 1;
const correctCounts: Record<number, number> = {};
for (const i of items) correctCounts[i.correctCount] = (correctCounts[i.correctCount] ?? 0) + 1;
const single = items.filter((i) => i.correctCount === 1);

const KEYWORDS: [string, RegExp][] = [
  ["MOST cost-effective", /most cost[- ]effective/i],
  ["LEAST operational overhead", /least operational overhead/i],
  ["MOST operationally efficient", /most operationally efficient/i],
  ["MOST secure", /most secure/i],
  ["highly available", /highly available/i],
  ["LEAST amount of / fewest changes", /least (amount of|number of)|fewest/i],
  ["(Choose TWO.)", /choose two/i],
  ["(Choose THREE.)", /choose three/i],
];

const lines = [
  "# Legacy SAA-C03 bank: aggregate format numbers",
  "",
  `Generated ${new Date().toISOString().slice(0, 10)} by \`npm run content:legacy-stats\` (local only, D20).`,
  "Numbers only. No question text was printed, stored or reused. Use these with AWS's official sample questions to calibrate format, not content.",
  "",
  `Items: ${items.length}`,
  "",
  "| Measure | Value |",
  "| --- | --- |",
  `| Stem words, mean | ${mean(stems).toFixed(0)} |`,
  `| Stem words, p10 / median / p90 | ${quantile(stems, 0.1)} / ${quantile(stems, 0.5)} / ${quantile(stems, 0.9)} |`,
  `| Option words, mean | ${mean(opts).toFixed(0)} |`,
  `| Option words, p10 / median / p90 | ${quantile(opts, 0.1)} / ${quantile(opts, 0.5)} / ${quantile(opts, 0.9)} |`,
  `| Multi-answer share | ${pct(multi.length)} |`,
  `| Options per item | ${Object.entries(optionCounts).map(([k, v]) => `${k}: ${pct(v)}`).join(", ")} |`,
  `| Correct answers per item | ${Object.entries(correctCounts).map(([k, v]) => `${k}: ${pct(v)}`).join(", ")} |`,
  `| Single-answer items where the correct option is the longest | ${((single.filter((i) => i.correctIsLongest).length / single.length) * 100).toFixed(1)}% (25% = no length bias) |`,
  "",
  "Keyword share (stems containing the phrase):",
  "",
  "| Phrase | Share |",
  "| --- | --- |",
  ...KEYWORDS.map(([label, re]) => `| ${label} | ${pct(items.filter((i) => re.test(i.stem)).length)} |`),
  "",
  "The legacy bank has no difficulty field, so the 30/50/20 easy/medium/hard mix comes from the spec, not from these numbers.",
  "",
];
writeFileSync(join(root, "docs/legacy-style-stats.md"), lines.join("\n"), "utf8");
console.log(lines.filter((l) => l.startsWith("|") || l.startsWith("Items")).join("\n"));
