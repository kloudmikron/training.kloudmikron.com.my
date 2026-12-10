import { readFileSync } from "node:fs";

/** Minimal RFC 4180 CSV parser (quoted fields, doubled quotes, CRLF, BOM). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

export interface Bullet {
  /** Stable-by-position id: "<task>.<k|s><n>", e.g. "1.2.k3". */
  id: string;
  domain: string;
  task: string;
  kind: "knowledge" | "skill";
  text: string;
  services: string[];
  targetQuestions: number;
  targetCards: number;
  notes: string;
}

export interface Coverage {
  bullets: Bullet[];
  inScope: Map<string, { targetCards: number; notes: string }>;
  outOfScope: Set<string>;
  /** Every name that may appear in a services field (in-scope services + names used in bullets). */
  knownServices: Set<string>;
  /** True when the CSV has a bullet_id column. */
  hasIdColumn: boolean;
}

const splitServices = (s: string) =>
  s
    .split(";")
    .map((x) => x.trim())
    .filter(Boolean);

export function parseCoverage(text: string): Coverage {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new Error("coverage CSV is empty");
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`coverage CSV has no "${name}" column`);
    return i;
  };
  const c = {
    domain: col("domain_id"),
    task: col("task_id"),
    type: col("bullet_type"),
    text: col("bullet_text"),
    services: col("services"),
    tq: col("target_questions"),
    tc: col("target_cards"),
    notes: col("notes"),
    /** bullet_id column. When present it is the only source of ids (empty = not assigned yet). */
    id: header.indexOf("bullet_id"),
  };
  const bullets: Bullet[] = [];
  const counters = new Map<string, number>();
  const inScope = new Map<string, { targetCards: number; notes: string }>();
  const outOfScope = new Set<string>();
  const knownServices = new Set<string>();

  for (const r of rows) {
    const type = r[c.type]?.trim();
    const text = r[c.text]?.trim() ?? "";
    const notes = r[c.notes]?.trim() ?? "";
    if (type === "knowledge" || type === "skill") {
      const task = r[c.task]!.trim();
      const key = `${task}.${type[0]}`;
      const n = (counters.get(key) ?? 0) + 1;
      counters.set(key, n);
      const services = splitServices(r[c.services] ?? "");
      services.forEach((s) => knownServices.add(s));
      const explicit = c.id >= 0 ? r[c.id]?.trim() : "";
      bullets.push({
        id: c.id >= 0 ? (explicit ?? "") : `${key}${n}`,
        domain: r[c.domain]!.trim(),
        task,
        kind: type,
        text,
        services,
        targetQuestions: Number(r[c.tq]),
        targetCards: Number(r[c.tc]),
        notes,
      });
    } else if (type === "service") {
      inScope.set(text, { targetCards: Number(r[c.tc]), notes });
      knownServices.add(text);
    } else if (type === "out_of_scope_service") {
      outOfScope.add(text);
    } else {
      throw new Error(`coverage CSV: unknown bullet_type "${type}"`);
    }
  }
  return { bullets, inScope, outOfScope, knownServices, hasIdColumn: c.id >= 0 };
}

export function loadCoverage(path: string): Coverage {
  return parseCoverage(readFileSync(path, "utf8"));
}
