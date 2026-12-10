/**
 * Permanent coverage topic ids. The lock file records every id ever issued and
 * the bullet text it was issued for, so a renumbered, reused, removed or
 * re-pointed id is caught automatically (decision 0001).
 */
import type { Coverage } from "./coverage.ts";
import type { Finding } from "./checks.ts";

export type IdLock = Record<string, { text: string; issued: string; retired?: string }>;

const ID = /^(\d+\.\d+)\.([ks])(\d+)$/;

export function lockPathFor(coverageFile: string): string {
  return coverageFile.replace(/\.csv$/, ".ids.json");
}

export function checkBulletIds(cov: Coverage, lock: IdLock | null, where: string): Finding[] {
  const out: Finding[] = [];
  const err = (message: string) => out.push({ level: "error", where, message });
  if (!cov.hasIdColumn) {
    err("coverage CSV has no bullet_id column; run npm run content:ids");
    return out;
  }
  if (!lock) {
    err("bullet id lock file is missing; run npm run content:ids");
    return out;
  }
  const seen = new Set<string>();
  for (const b of cov.bullets) {
    if (!b.id) {
      err(`bullet "${b.text.slice(0, 60)}" has no bullet_id; run npm run content:ids`);
      continue;
    }
    const m = ID.exec(b.id);
    if (!m) err(`bullet_id ${b.id} is not in <task>.<k|s><n> form`);
    else {
      if (m[1] !== b.task) err(`bullet_id ${b.id} is in task ${b.task}`);
      if (m[2] !== b.kind[0]) err(`bullet_id ${b.id} is a ${b.kind} bullet`);
    }
    if (seen.has(b.id)) err(`bullet_id ${b.id} is used twice`);
    seen.add(b.id);
    const locked = lock[b.id];
    if (!locked) err(`bullet_id ${b.id} is not in the lock file (ids are issued only by npm run content:ids)`);
    else if (locked.retired) err(`bullet_id ${b.id} was retired on ${locked.retired} and cannot be reused`);
    else if (locked.text !== b.text)
      err(`bullet_id ${b.id} now points at different text (renumbered or edited?). If the guide wording changed, run npm run content:ids -- --accept-text ${b.id}`);
  }
  for (const [id, l] of Object.entries(lock))
    if (!l.retired && !seen.has(id)) err(`bullet_id ${id} is in the lock file but missing from the CSV; restore it or run npm run content:ids -- --retire ${id}`);
  return out;
}

/** Next free number per task+kind, counting every id ever issued (retired ones included). */
export function nextIds(cov: Coverage, lock: IdLock): Map<number, string> {
  const max = new Map<string, number>();
  const bump = (id: string) => {
    const m = ID.exec(id);
    if (m) max.set(`${m[1]}.${m[2]}`, Math.max(max.get(`${m[1]}.${m[2]}`) ?? 0, Number(m[3])));
  };
  Object.keys(lock).forEach(bump);
  cov.bullets.forEach((b) => b.id && bump(b.id));
  const out = new Map<number, string>();
  cov.bullets.forEach((b, i) => {
    if (b.id) return;
    const key = `${b.task}.${b.kind[0]}`;
    const n = (max.get(key) ?? 0) + 1;
    max.set(key, n);
    out.set(i, `${key}${n}`);
  });
  return out;
}
