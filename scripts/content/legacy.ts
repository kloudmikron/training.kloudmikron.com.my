/**
 * LOCAL ONLY. Reads the private legacy bank for similarity scores and aggregate
 * numbers. Never prints, copies or returns legacy question text. Never runs in CI.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export interface LegacyItem {
  id: string;
  /** Stem + options, used only to build fingerprints in memory. */
  text: string;
  stemWords: number;
  optionCount: number;
  optionWords: number[];
  correctCount: number;
  correctIsLongest: boolean;
  stem: string;
}

export function legacyDir(): string {
  const dir = process.env.LEGACY_BANK_DIR ?? resolve(import.meta.dirname, "../../../aws-cert-trainer");
  if (!existsSync(join(dir, "data"))) {
    console.error(`Legacy bank not found at ${dir}. This check runs locally only; set LEGACY_BANK_DIR.`);
    process.exit(2);
  }
  return dir;
}

interface RawLegacy {
  id: string;
  question: string;
  options: Record<string, string> | string[];
  answer: string[];
}

const wc = (s: string) => s.split(/\s+/).filter(Boolean).length;

function toItem(r: RawLegacy): LegacyItem {
  const opts = Array.isArray(r.options) ? r.options : Object.values(r.options);
  const keys = Array.isArray(r.options) ? opts.map((_, i) => "ABCDEFGH"[i]!) : Object.keys(r.options);
  const optionWords = opts.map(wc);
  const longest = Math.max(...optionWords);
  const correctIdx = r.answer.map((a) => keys.indexOf(a)).filter((i) => i >= 0);
  return {
    id: r.id,
    text: [r.question, ...opts].join(" \n "),
    stem: r.question,
    stemWords: wc(r.question),
    optionCount: opts.length,
    optionWords,
    correctCount: r.answer.length,
    correctIsLongest: correctIdx.length === 1 && optionWords[correctIdx[0]!] === longest,
  };
}

const read = (dir: string, file: string): RawLegacy[] => JSON.parse(readFileSync(join(dir, file), "utf8"));

/** Every dump-derived item (SAA + CLF), de-duplicated by id. Excludes the focus-* items. */
export function loadDumpItems(dir: string): LegacyItem[] {
  const byId = new Map<string, LegacyItem>();
  for (const f of ["data/saa-c03.json", "data/saa-focus.json", "data/clf-c02.json", "data/unique.json"]) {
    for (const r of read(dir, f)) if (!r.id.startsWith("focus-") && !byId.has(r.id)) byId.set(r.id, toItem(r));
  }
  return [...byId.values()];
}

export function loadSaaDump(dir: string): LegacyItem[] {
  return read(dir, "data/saa-c03.json").map(toItem);
}

/** The 50 separately written focus-* items (allowed as draft candidates, D19). */
export function loadFocusItems(dir: string): LegacyItem[] {
  return read(dir, "data/saa-focus.json")
    .filter((r) => r.id.startsWith("focus-"))
    .map(toItem);
}
