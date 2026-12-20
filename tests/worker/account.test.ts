import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startHarness } from "./harness.ts";

let h: Awaited<ReturnType<typeof startHarness>>;
beforeAll(async () => {
  h = await startHarness();
}, 60_000);
afterAll(async () => h?.dispose());

describe("data export", () => {
  it("needs a session", async () => {
    expect((await h.call("/api/me/export")).status).toBe(401);
  });

  it("returns only the signed-in user's data, as a download", async () => {
    const ca = await h.signIn("export-a@example.com");
    await h.signIn("export-b@example.com");
    const r = await h.call("/api/me/export", { cookie: ca });
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Disposition")).toContain("attachment");
    expect(r.json.account.email).toBe("export-a@example.com");
    expect(r.json.account.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(r.json.sessions.length).toBe(1);
    const text = JSON.stringify(r.json);
    expect(text).not.toContain("export-b@example.com");
    expect(text).not.toMatch(/token|hash/i);
  });
});

describe("account deletion", () => {
  it("needs a session and a JSON request from our origin", async () => {
    expect((await h.call("/api/me", { method: "DELETE", body: {} })).status).toBe(401);
    const cookie = await h.signIn("csrf-del@example.com");
    expect((await h.call("/api/me", { method: "DELETE", cookie })).status).toBe(415);
    expect((await h.call("/api/me", { method: "DELETE", body: {}, cookie, headers: { Origin: "https://evil.example" } })).status).toBe(403);
    expect((await h.call("/api/me", { cookie })).status).toBe(200);
  });

  it("deletes the account, its sessions and pending codes, and nobody else's", async () => {
    const email = "delete-me@example.com";
    const cookie = await h.signIn(email);
    const other = await h.signIn("keep-me@example.com");
    await h.signIn(email); // a second session
    await h.db.prepare("DELETE FROM rate_limits WHERE key LIKE 'code:cool:%'").run();
    await h.call("/api/auth/request-code", { body: { email } }); // a pending code

    const r = await h.call("/api/me", { method: "DELETE", body: {}, cookie });
    expect(r.status).toBe(200);
    expect(r.headers.get("Set-Cookie")).toMatch(/__Host-session=;.*Max-Age=0/);

    const count = async (sql: string) => (await h.db.prepare(sql).bind(email).first<{ n: number }>())!.n;
    expect(await count("SELECT COUNT(*) AS n FROM users WHERE email = ?1")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM ba_verification WHERE identifier = 'sign-in-otp-' || ?1")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM ba_session s LEFT JOIN users u ON u.id = s.user_id WHERE u.id IS NULL OR u.email = ?1")).toBe(0);
    expect((await h.call("/api/me", { cookie })).status).toBe(401);
    expect((await h.call("/api/me", { cookie: other })).json.user.email).toBe("keep-me@example.com");
  });

  it("the same email can sign up again afterwards as a new account", async () => {
    const email = "again@example.com";
    const first = await h.signIn(email);
    const oldId = (await h.call("/api/me", { cookie: first })).json.user.id;
    await h.call("/api/me", { method: "DELETE", body: {}, cookie: first });
    await h.db.prepare("UPDATE rate_limits SET count = 0").run();
    const second = await h.signIn(email);
    expect((await h.call("/api/me", { cookie: second })).json.user.id).not.toBe(oldId);
  });
});
