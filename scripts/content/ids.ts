/**
 * npm run content:ids [-- --exam saa-c03] [--accept-text <id>] [--retire <id>]
 * Issues ids to coverage bullets that have none, and keeps the lock file in step.
 * Never renumbers an existing id.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkBulletIds, lockPathFor, nextIds, type IdLock } from "./bullet-ids.ts";
import { parseCoverage } from "./coverage.ts";
import { examSchema } from "./schema.ts";

const root = resolve(import.meta.dirname, "../..");
const args = process.argv.slice(2);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const exam = examSchema.parse(JSON.parse(readFileSync(join(root, "content/exams", `${arg("--exam") ?? "saa-c03"}.json`), "utf8")));
const csvPath = join(root, exam.coverageFile);
const lockPath = join(root, lockPathFor(exam.coverageFile));
const today = new Date().toISOString().slice(0, 10);

let raw = readFileSync(csvPath, "utf8");
const eol = raw.includes("\r\n") ? "\r\n" : "\n";
let cov = parseCoverage(raw);
const lock: IdLock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, "utf8")) : {};

if (!cov.hasIdColumn) {
  console.error("The CSV has no bullet_id column. Add an empty bullet_id column as the last column, then rerun.");
  process.exit(1);
}

// Assign ids to bullet rows that have none (bullet_id is the last column, so those lines end in ",").
const fresh = nextIds(cov, lock);
if (fresh.size) {
  const lines = raw.replace(/\r?\n$/, "").split(/\r?\n/);
  let bullet = -1;
  for (let i = 1; i < lines.length; i++) {
    if (!/^d\d+,/.test(lines[i]!) || !/,(knowledge|skill),/.test(lines[i]!)) continue;
    bullet++;
    const id = fresh.get(bullet);
    if (id) {
      if (!lines[i]!.endsWith(",")) throw new Error(`row ${i + 1}: expected an empty last column`);
      lines[i] += id;
    }
  }
  raw = (raw.startsWith("﻿") ? "" : "﻿") + lines.join(eol) + eol;
  writeFileSync(csvPath, raw, "utf8");
  cov = parseCoverage(raw);
}

const accept = arg("--accept-text");
const retire = arg("--retire");
for (const b of cov.bullets) {
  if (!lock[b.id]) lock[b.id] = { text: b.text, issued: today };
  else if (accept === b.id) lock[b.id]!.text = b.text;
}
if (retire) {
  if (!lock[retire]) throw new Error(`${retire} is not in the lock file`);
  if (cov.bullets.some((b) => b.id === retire)) throw new Error(`${retire} is still in the CSV; remove the row first`);
  lock[retire]!.retired = today;
}
const sorted = Object.fromEntries(Object.entries(lock).sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true })));
writeFileSync(lockPath, JSON.stringify(sorted, null, 2) + "\n", "utf8");

const problems = checkBulletIds(cov, sorted, exam.coverageFile);
console.log(`${exam.code}: ${cov.bullets.length} bullets, ${fresh.size} new ids issued, lock has ${Object.keys(sorted).length} ids`);
for (const p of problems) console.log(`  error ${p.message}`);
process.exit(problems.length ? 1 : 0);
