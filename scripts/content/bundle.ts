/**
 * npm run content:bundle — writes src/shared/cards.generated.json from published cards.
 * Only `published` cards ship (hard rule 4). content:check fails when the file is stale.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { readYamlDir } from "./bank.ts";
import { cardSchema, examSchema } from "./schema.ts";
import type { CardBundle } from "../../src/shared/cards.ts";

export const root = resolve(import.meta.dirname, "../..");
export const BUNDLE_PATH = join(root, "src/shared/cards.generated.json");

export function buildBundle(): CardBundle {
  const bundle: CardBundle = { exams: [], cards: [] };
  for (const file of readdirSync(join(root, "content/exams")).filter((f) => f.endsWith(".json")).sort()) {
    const exam = examSchema.parse(JSON.parse(readFileSync(join(root, "content/exams", file), "utf8")));
    if (exam.status !== "active") continue;
    bundle.exams.push({ code: exam.code, name: exam.name, domains: exam.domains.map((d) => ({ id: d.id, name: d.name })) });
    for (const raw of readYamlDir(join(root, exam.cardDir))) {
      const parsed = cardSchema.safeParse(raw.data);
      if (!parsed.success || parsed.data.status !== "published") continue;
      const c = parsed.data;
      const domain = c.deck.split("/")[1] ?? "";
      bundle.cards.push({ id: c.id, exam: exam.code, domain, services: c.services, type: c.type, front: c.front, back: c.back, hint: c.hint ?? null, sources: c.sources });
    }
  }
  bundle.cards.sort((a, b) => a.id.localeCompare(b.id));
  return bundle;
}

export const serialize = (b: CardBundle) => JSON.stringify(b, null, 1) + "\n";

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const b = buildBundle();
  writeFileSync(BUNDLE_PATH, serialize(b));
  console.log(`wrote ${b.cards.length} published cards for ${b.exams.map((e) => e.code).join(", ")}`);
}
