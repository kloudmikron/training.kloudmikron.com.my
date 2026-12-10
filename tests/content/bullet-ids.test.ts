import { describe, expect, it } from "vitest";
import { checkBulletIds, nextIds, type IdLock } from "../../scripts/content/bullet-ids.ts";
import { parseCoverage } from "../../scripts/content/coverage.ts";

const H = "domain_id,domain_name,domain_weight,task_id,task_statement,bullet_type,bullet_text,services,target_questions,target_cards,notes,bullet_id\n";
const row = (kind: string, text: string, id: string) => `d1,One,1,1.1,Task,${kind},${text},Amazon S3,2,1,,${id}\n`;
const lock: IdLock = { "1.1.k1": { text: "Alpha", issued: "2026-12-10" }, "1.1.k2": { text: "Bravo", issued: "2026-12-10" } };
const msgs = (csv: string, l: IdLock | null = lock) => checkBulletIds(parseCoverage(H + csv), l, "cov").map((f) => f.message);

describe("bullet id lock", () => {
  it("passes when CSV and lock agree", () => expect(msgs(row("knowledge", "Alpha", "1.1.k1") + row("knowledge", "Bravo", "1.1.k2"))).toEqual([]));

  it("catches renumbering (ids swapped between rows)", () => {
    const m = msgs(row("knowledge", "Alpha", "1.1.k2") + row("knowledge", "Bravo", "1.1.k1")).join("\n");
    expect(m).toMatch(/1.1.k2 now points at different text/);
    expect(m).toMatch(/1.1.k1 now points at different text/);
  });

  it("catches a deleted row and a hand-made id", () => {
    const m = msgs(row("knowledge", "Alpha", "1.1.k1") + row("knowledge", "Charlie", "1.1.k9")).join("\n");
    expect(m).toMatch(/1.1.k2 is in the lock file but missing/);
    expect(m).toMatch(/1.1.k9 is not in the lock file/);
  });

  it("catches wrong kind, wrong task, duplicates and missing ids", () => {
    const m = msgs(row("skill", "Alpha", "1.1.k1") + row("knowledge", "Bravo", "1.1.k1") + row("knowledge", "New", "")).join("\n");
    expect(m).toMatch(/is a skill bullet/);
    expect(m).toMatch(/used twice/);
    expect(m).toMatch(/has no bullet_id/);
  });

  it("never reuses a retired id", () => {
    const l: IdLock = { ...lock, "1.1.k3": { text: "Old", issued: "2026-12-10", retired: "2026-12-11" } };
    const cov = parseCoverage(H + row("knowledge", "Alpha", "1.1.k1") + row("knowledge", "Bravo", "1.1.k2") + row("knowledge", "New", ""));
    expect([...nextIds(cov, l).values()]).toEqual(["1.1.k4"]);
    expect(msgs(row("knowledge", "Alpha", "1.1.k1") + row("knowledge", "Bravo", "1.1.k2") + row("knowledge", "Old", "1.1.k3"), l).join()).toMatch(/retired/);
  });

  it("requires the column and the lock", () => {
    expect(checkBulletIds(parseCoverage(H.replace(",bullet_id", "") + "d1,One,1,1.1,T,knowledge,A,S,2,1,\n"), lock, "c")[0]!.message).toMatch(/no bullet_id column/);
    expect(msgs(row("knowledge", "Alpha", "1.1.k1"), null)[0]).toMatch(/lock file is missing/);
  });
});
