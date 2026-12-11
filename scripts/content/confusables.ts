import { readFileSync } from "node:fs";
import { parseCsv } from "./coverage.ts";

/** A set of services or features learners often mix up, with the AWS page that tells them apart. */
export interface ConfusableGroup {
  id: string;
  /** The things being compared, e.g. "ALB; NLB; GWLB" (may be features of one service). */
  compares: string[];
  /** Coverage service names involved. */
  services: string[];
  distinction: string;
  sources: string[];
}

export const GROUP_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const split = (s: string | undefined) =>
  (s ?? "")
    .split(";")
    .map((x) => x.trim())
    .filter(Boolean);

export function parseConfusables(text: string): ConfusableGroup[] {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new Error("confusables CSV is empty");
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`confusables CSV has no "${name}" column`);
    return i;
  };
  const c = { id: col("group_id"), compares: col("compares"), services: col("services"), distinction: col("distinction"), sources: col("sources") };
  return rows.map((r) => ({
    id: r[c.id]?.trim() ?? "",
    compares: split(r[c.compares]),
    services: split(r[c.services]),
    distinction: r[c.distinction]?.trim() ?? "",
    sources: split(r[c.sources]),
  }));
}

export function loadConfusables(path: string): ConfusableGroup[] {
  return parseConfusables(readFileSync(path, "utf8"));
}
