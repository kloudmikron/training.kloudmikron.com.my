/**
 * npm run content:check [-- --launch] [--no-links] [--exam saa-c03] [--json]
 * Validates exam configs, questions and cards (spec §7.4 step 2).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { readYamlDir } from "./bank.ts";
import { runChecks, type Finding } from "./checks.ts";
import { loadCoverage } from "./coverage.ts";
import { loadConfusables } from "./confusables.ts";
import { checkBulletIds, lockPathFor, type IdLock } from "./bullet-ids.ts";
import { existsSync } from "node:fs";
import { checkLinks } from "./links.ts";
import { examSchema } from "./schema.ts";
import { BUNDLE_PATH, buildBundle, buildQuestionBundle, QUESTION_BUNDLE_PATH, serialize } from "./bundle.ts";

const root = resolve(import.meta.dirname, "../..");
const args = process.argv.slice(2);
const launch = args.includes("--launch");
const links = !args.includes("--no-links");
const json = args.includes("--json");
const only = args.includes("--exam") ? args[args.indexOf("--exam") + 1] : undefined;

let failed = false;

// The app ships the card and question bundles; each must match the published items exactly.
if (!only) {
  const bundles = [
    ["src/shared/cards.generated.json", BUNDLE_PATH, () => serialize(buildBundle())],
    ["src/worker/questions.generated.json", QUESTION_BUNDLE_PATH, () => serialize(buildQuestionBundle())],
  ] as const;
  for (const [name, path, build] of bundles) {
    const current = existsSync(path) ? readFileSync(path, "utf8").replace(/\r\n/g, "\n") : "";
    if (current !== build()) {
      console.error(`error   ${name} is stale: run npm run content:bundle`);
      failed = true;
    }
  }
}
const examFiles = readdirSync(join(root, "content/exams")).filter((f) => f.endsWith(".json") && (!only || f === `${only}.json`));
if (!examFiles.length) {
  console.error("No exam configs found.");
  process.exit(1);
}

for (const file of examFiles) {
  const parsed = examSchema.safeParse(JSON.parse(readFileSync(join(root, "content/exams", file), "utf8")));
  if (!parsed.success) {
    console.error(`content/exams/${file}:`);
    for (const i of parsed.error.issues) console.error(`  error  ${i.path.join(".")}: ${i.message}`);
    failed = true;
    continue;
  }
  const exam = parsed.data;
  const coverage = loadCoverage(join(root, exam.coverageFile));
  const lockFile = join(root, lockPathFor(exam.coverageFile));
  const lock: IdLock | null = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, "utf8")) : null;
  const result = runChecks(
    {
      exam,
      coverage,
      questions: readYamlDir(join(root, exam.questionDir)),
      cards: readYamlDir(join(root, exam.cardDir)),
      confusables: exam.confusablesFile ? loadConfusables(join(root, exam.confusablesFile)) : undefined,
    },
    { launch },
  );

  result.findings.unshift(...checkBulletIds(coverage, lock, exam.coverageFile));

  if (links) {
    const live = [...result.questions, ...result.cards].filter((i) => i.status !== "retired");
    const groups = exam.confusablesFile ? loadConfusables(join(root, exam.confusablesFile)) : [];
    const status = await checkLinks([...live.flatMap((i) => i.sources), ...result.cards.flatMap((c) => c.alternatives.map((a) => a.source)), ...groups.flatMap((g) => g.sources)]);
    for (const g of groups)
      for (const url of g.sources) {
        const problem = status.get(url);
        if (problem) result.findings.push({ level: "error", where: `${exam.confusablesFile}: ${g.id}`, message: `source ${url} → ${problem}` });
      }
    for (const item of live)
      for (const url of [...item.sources, ...("alternatives" in item ? item.alternatives.map((a) => a.source) : [])]) {
        const problem = status.get(url);
        if (problem) result.findings.push({ level: "error", where: item.id, message: `source ${url} → ${problem}` });
      }
  }

  const errors = result.findings.filter((f) => f.level === "error");
  const warnings = result.findings.filter((f) => f.level === "warning");
  if (errors.length) failed = true;

  if (json) {
    console.log(JSON.stringify({ exam: exam.code, ...result, questions: undefined, cards: undefined }, null, 2));
    continue;
  }
  const show = (f: Finding) => console.log(`  ${f.level === "error" ? "error  " : "warning"} ${f.where}: ${f.message}`);
  const reached = result.bullets.filter((b) => b.published >= b.target).length;
  console.log(`${exam.code} (guide ${exam.examGuideVersion}, verified ${exam.verifiedOn})${launch ? " [launch gate]" : ""}`);
  console.log(`  questions: ${result.questions.length} ${JSON.stringify(result.byStatus)} · cards: ${result.cards.length}`);
  console.log(
    `  per domain (active/published/mock quota): ${Object.entries(result.byDomain)
      .map(([d, v]) => `${d} ${v.active}/${v.published}/${v.quota}`)
      .join(" · ")}`,
  );
  console.log(`  bullets at published minimum: ${reached}/${result.bullets.length}${links ? "" : " · links not checked (--no-links)"}`);
  if (result.groups.length) {
    const full = result.groups.filter((g) => g.cards > 0 && g.questions > 0).length;
    console.log(`  confusable groups with a published comparison card and question: ${full}/${result.groups.length}`);
  }
  errors.forEach(show);
  warnings.forEach(show);
  console.log(`  ${errors.length} errors, ${warnings.length} warnings`);
}

process.exit(failed ? 1 : 0);
