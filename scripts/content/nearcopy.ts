/**
 * LOCAL ONLY. npm run content:nearcopy [-- --focus] [--dir <folder of question YAML>]
 * Scores each candidate against every dump-derived legacy item and prints only
 * ids and similarity numbers. Writes .local/nearcopy-<date>.csv (UTF-8 BOM).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { readYamlDir } from "./bank.ts";
import { legacyDir, loadDumpItems, loadFocusItems } from "./legacy.ts";
import { compare, fingerprint, NEAR_COPY, questionText, verdict } from "./similarity.ts";

const root = resolve(import.meta.dirname, "../..");
const args = process.argv.slice(2);
const dir = legacyDir();

let candidates: { id: string; text: string }[];
if (args.includes("--focus")) {
  candidates = loadFocusItems(dir).map((f) => ({ id: f.id, text: f.text }));
} else {
  const qdir = args.includes("--dir") ? resolve(args[args.indexOf("--dir") + 1]!) : join(root, "content/questions");
  candidates = readYamlDir(qdir).flatMap((f) => {
    const d = f.data as { id?: string; stem?: string; options?: { text: string }[] } | null;
    return d?.id && d.stem ? [{ id: d.id, text: questionText(d.stem, (d.options ?? []).map((o) => o.text)) }] : [];
  });
}

const legacy = loadDumpItems(dir).map((l) => ({ id: l.id, fp: fingerprint(l.text) }));
const rows = candidates.map((c) => {
  const fp = fingerprint(c.text);
  let best = { id: "", containment: 0, cosine: 0, score: 0 };
  for (const l of legacy) {
    const s = compare(fp, l.fp);
    if (s.score > best.score) best = { id: l.id, ...s };
  }
  return { candidate: c.id, nearest: best.id, ...best, verdict: verdict(best, NEAR_COPY) };
});

rows.sort((a, b) => b.score - a.score);
const counts = { reject: 0, review: 0, ok: 0 };
for (const r of rows) counts[r.verdict]++;

const outDir = join(root, ".local");
mkdirSync(outDir, { recursive: true });
const file = join(outDir, `nearcopy-${new Date().toISOString().slice(0, 10)}.csv`);
const csv = ["candidate,nearest_legacy_id,containment,cosine,score,verdict"]
  .concat(rows.map((r) => [r.candidate, r.nearest, r.containment.toFixed(3), r.cosine.toFixed(3), r.score.toFixed(3), r.verdict].join(",")))
  .join("\r\n");
writeFileSync(file, "\uFEFF" + csv + "\r\n", "utf8");

console.log(`Near-copy check: ${rows.length} candidates vs ${legacy.length} dump items (reject: score ≥ ${NEAR_COPY.reject} or phrase overlap ≥ ${NEAR_COPY.rejectContainment}; review: score ≥ ${NEAR_COPY.review})`);
console.log(`  reject ${counts.reject} · review ${counts.review} · ok ${counts.ok}`);
for (const r of rows.filter((x) => x.verdict !== "ok"))
  console.log(`  ${r.verdict.padEnd(6)} ${r.candidate} score ${r.score.toFixed(2)} (containment ${r.containment.toFixed(2)}, cosine ${r.cosine.toFixed(2)})`);
console.log(`  scores written to ${file}`);
process.exit(counts.reject ? 1 : 0);
