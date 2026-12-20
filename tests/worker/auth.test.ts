import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AUTH } from "../../src/worker/auth.ts";
import { app } from "../../src/worker/index.ts";
import { forUser } from "../../src/worker/db.ts";
import { EmailUnavailable, sendCode } from "../../src/worker/mail.ts";
import { startHarness } from "./harness.ts";

let h: Awaited<ReturnType<typeof startHarness>>;
beforeAll(async () => {
  h = await startHarness();
}, 60_000);
afterAll(async () => h?.dispose());

const code = async (email: string) => (await h.call(`/api/dev/outbox?email=${encodeURIComponent(email)}`)).json.code as string;

describe("email passcode sign-in", () => {
  it("health works and /me needs a session", async () => {
    expect((await h.call("/api/health")).json).toEqual({ ok: true });
    expect((await h.call("/api/me")).status).toBe(401);
  });

  it("signs in with the emailed code and sets a secure session cookie", async () => {
    const r = await h.call("/api/auth/request-code", { body: { email: "  Alice@Example.com " } });
    expect(r.json).toEqual({ ok: true });
    const c = await code("alice@example.com");
    expect(c).toMatch(/^\d{6}$/);
    const v = await h.call("/api/auth/verify", { body: { email: "alice@example.com", code: c } });
    expect(v.status).toBe(200);
    const cookie = v.headers.get("Set-Cookie")!;
    expect(cookie).toMatch(/^__Host-session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Max-Age=2592000/);
    const me = await h.call("/api/me", { cookie: cookie.split(";")[0] });
    expect(me.json.user.email).toBe("alice@example.com");
  });

  it("stores only hashes of codes and session tokens", async () => {
    const email = "hash@example.com";
    await h.call("/api/auth/request-code", { body: { email } });
    const c = await code(email);
    const row = await h.db.prepare("SELECT value FROM ba_verification WHERE identifier = ?1").bind(`sign-in-otp-${email}`).first<{ value: string }>();
    expect(row!.value).toMatch(/^[0-9a-f]{64}:0$/);
    expect(row!.value).not.toContain(c);
    const cookie = await (async () => {
      const v = await h.call("/api/auth/verify", { body: { email, code: c } });
      return decodeURIComponent(v.headers.get("Set-Cookie")!.split(";")[0]!.split("=")[1]!);
    })();
    const raw = cookie.split(".")[0]!; // Better Auth signs the cookie as <token>.<signature>
    const tokens = await h.db.prepare("SELECT token FROM ba_session").all<{ token: string }>();
    expect(tokens.results.length).toBeGreaterThan(0);
    expect(tokens.results.every((t) => /^[0-9a-f]{64}$/.test(t.token))).toBe(true);
    expect(tokens.results.some((t) => t.token === raw || cookie.includes(t.token))).toBe(false);
  });

  it("an account from before Better Auth keeps its id and data", async () => {
    const id = "legacy-user-0001";
    const t = Date.UTC(2026, 0, 2);
    await h.db.prepare("INSERT INTO users (id, email, display_name, created_at, last_seen_at, email_verified) VALUES (?1, 'legacy@example.com', NULL, ?2, ?2, 1)").bind(id, t).run();
    const cookie = await h.signIn("legacy@example.com");
    const me = await h.call("/api/me", { cookie });
    expect(me.json.user).toMatchObject({ id, email: "legacy@example.com", displayName: null });
    const row = await h.db.prepare("SELECT created_at, last_seen_at FROM users WHERE id = ?1").bind(id).first<{ created_at: number; last_seen_at: number }>();
    expect(row!.created_at).toBe(t);
    expect(row!.last_seen_at).toBeGreaterThan(t);
    expect((await h.db.prepare("SELECT COUNT(*) AS n FROM users WHERE email = 'legacy@example.com'").first<{ n: number }>())!.n).toBe(1);
  });

  it("new accounts get integer-ms created_at and no IP or user agent on sessions", async () => {
    const cookie = await h.signIn("fresh@example.com");
    expect((await h.call("/api/me", { cookie })).status).toBe(200);
    const u = await h.db.prepare("SELECT id, created_at, last_seen_at FROM users WHERE email = 'fresh@example.com'").first<{ id: string; created_at: number; last_seen_at: number }>();
    expect(typeof u!.created_at).toBe("number");
    expect(u!.id).toMatch(/^[0-9a-f-]{36}$/);
    const s = await h.db.prepare("SELECT ip_address, user_agent FROM ba_session WHERE user_id = ?1").bind(u!.id).first<{ ip_address: string | null; user_agent: string | null }>();
    expect(s).toEqual({ ip_address: null, user_agent: null });
  });

  it("reports tries left after a wrong code", async () => {
    const email = "left@example.com";
    await h.call("/api/auth/request-code", { body: { email } });
    const c = await code(email);
    const wrong = c === "000000" ? "111111" : "000000";
    expect((await h.call("/api/auth/verify", { body: { email, code: wrong } })).json).toEqual({ error: "invalid_code", attemptsLeft: AUTH.maxAttempts - 1 });
  });

  it("a code works once", async () => {
    const email = "once@example.com";
    await h.call("/api/auth/request-code", { body: { email } });
    const c = await code(email);
    expect((await h.call("/api/auth/verify", { body: { email, code: c } })).status).toBe(200);
    expect((await h.call("/api/auth/verify", { body: { email, code: c } })).status).toBe(400);
  });

  it("locks the code after 5 wrong tries", async () => {
    const email = "tries@example.com";
    await h.call("/api/auth/request-code", { body: { email } });
    const c = await code(email);
    const wrong = c === "000000" ? "111111" : "000000";
    for (let i = 0; i < AUTH.maxAttempts; i++) expect((await h.call("/api/auth/verify", { body: { email, code: wrong } })).status).toBe(400);
    expect((await h.call("/api/auth/verify", { body: { email, code: c } })).json.error).toBe("invalid_code");
  });

  it("rejects an expired code", async () => {
    const email = "expired@example.com";
    await h.call("/api/auth/request-code", { body: { email } });
    const c = await code(email);
    await h.db.prepare("UPDATE ba_verification SET expires_at = ?2 WHERE identifier = ?1").bind(`sign-in-otp-${email}`, new Date(Date.now() - 1000).toISOString()).run();
    expect((await h.call("/api/auth/verify", { body: { email, code: c } })).status).toBe(400);
  });

  it("enforces the 60-second resend cool-down", async () => {
    const email = "cooldown@example.com";
    expect((await h.call("/api/auth/request-code", { body: { email } })).status).toBe(200);
    const again = await h.call("/api/auth/request-code", { body: { email } });
    expect(again.status).toBe(429);
    expect(again.json.retryAfter).toBeGreaterThan(0);
  });

  it("rate-limits codes per email", async () => {
    const email = "limit@example.com";
    for (let i = 0; i < AUTH.codesPerEmailPerHour; i++) {
      expect((await h.call("/api/auth/request-code", { body: { email } })).status).toBe(200);
      await h.db.prepare("DELETE FROM rate_limits WHERE key LIKE 'code:cool:%'").run(); // skip cool-down
    }
    expect((await h.call("/api/auth/request-code", { body: { email } })).status).toBe(429);
  });

  it("answers the same for new and existing emails", async () => {
    await h.signIn("known@example.com");
    const known = await h.call("/api/auth/request-code", { body: { email: "known@example.com" } });
    const unknown = await h.call("/api/auth/request-code", { body: { email: "nobody@example.com" } });
    expect(known.status).toBe(unknown.status);
    expect(known.json).toEqual(unknown.json);
  });

  it("validates input and rejects cross-origin or non-JSON posts", async () => {
    expect((await h.call("/api/auth/request-code", { body: { email: "not-an-email" } })).status).toBe(400);
    expect((await h.call("/api/auth/request-code", { body: { email: "a@b.co", extra: 1 } })).status).toBe(400);
    expect((await h.call("/api/auth/request-code", { body: { email: "x@example.com" }, headers: { Origin: "https://evil.example" } })).status).toBe(403);
    expect((await h.call("/api/auth/logout", { method: "POST" })).status).toBe(415);
  });

  it("logout ends the session", async () => {
    const cookie = await h.signIn("bye@example.com");
    expect((await h.call("/api/me", { cookie })).status).toBe(200);
    expect((await h.call("/api/auth/logout", { body: {}, cookie })).status).toBe(200);
    expect((await h.call("/api/me", { cookie })).status).toBe(401);
  });

  it("rejects an expired session", async () => {
    const cookie = await h.signIn("stale@example.com");
    await h.db.prepare("UPDATE ba_session SET expires_at = ?1").bind(new Date(0).toISOString()).run();
    expect((await h.call("/api/me", { cookie })).status).toBe(401);
  });

  it("sets security headers and no-store on API responses", async () => {
    const r = await h.call("/api/health");
    expect(r.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });
});

describe("environment guards", () => {
  it("the dev outbox is not reachable outside local development", async () => {
    const prod = await startHarness({ APP_ENV: "production", AUTH_SECRET: "x".repeat(32) });
    try {
      expect((await prod.call("/api/dev/outbox?email=a@b.co")).status).toBe(404);
      // No Turnstile secret in production: fail closed.
      expect((await prod.call("/api/auth/request-code", { body: { email: "a@b.co" } })).json.error).toBe("challenge_failed");
    } finally {
      await prod.dispose();
    }
  }, 60_000);

  it("the dev outbox answers only on localhost, even in development", async () => {
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
    const res = await app.fetch(new Request("https://training.example.com/api/dev/outbox?email=a@b.co"), h.env, ctx);
    expect(res.status).toBe(404);
  });

  it("wrangler.jsonc ships production settings by default and development only in env dev", () => {
    const raw = readFileSync(fileURLToPath(new URL("../../wrangler.jsonc", import.meta.url)), "utf8");
    const cfg = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, "")) as {
      vars: Record<string, string>;
      routes: { pattern: string; custom_domain: boolean }[];
      env: { dev: { vars: Record<string, string> } };
    };
    expect(cfg.vars).toMatchObject({ APP_ENV: "production", EMAIL_SENDING: "on", EMAIL_FROM: "KM Training Center <noreply@updates.kloudmikron.com.my>" });
    expect(cfg.routes).toEqual([{ pattern: "training.kloudmikron.com.my", custom_domain: true }]);
    expect(cfg.env.dev.vars).toMatchObject({ APP_ENV: "development", EMAIL_SENDING: "off" });
  });

  it("a provider rejection logs status and error name, never the address", async () => {
    const env = { ...h.env, APP_ENV: "production", EMAIL_SENDING: "on", RESEND_API_KEY: "re_test", EMAIL_FROM: "noreply@example.com" };
    const realFetch = globalThis.fetch;
    const realError = console.error;
    const logged: string[] = [];
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ name: "validation_error", message: "secret.person@example.org is not allowed" }), { status: 403 })) as typeof fetch;
    console.error = (...a: unknown[]) => void logged.push(a.join(" "));
    try {
      await expect(sendCode(env, "secret.person@example.org", "123456")).rejects.toBeInstanceOf(EmailUnavailable);
      expect(logged.join(" | ")).toContain("status 403, validation_error");
      expect(logged.join(" | ")).not.toContain("secret.person");
    } finally {
      globalThis.fetch = realFetch;
      console.error = realError;
    }
  });

  it("request-code answers 503 email_unavailable when production cannot send", async () => {
    const env = { ...h.env, APP_ENV: "production", EMAIL_SENDING: "off", AUTH_SECRET: "test-secret-for-this-case-only-000", TURNSTILE_SECRET_KEY: "ts_test" };
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ success: true }))) as typeof fetch; // Turnstile passes
    try {
      const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
      const res = await app.fetch(
        new Request("https://training.example/api/auth/request-code", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.9" }, body: JSON.stringify({ email: "nomail@example.com", turnstileToken: "t" }) }),
        env,
        ctx,
      );
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: "email_unavailable" });
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("production never sends email while EMAIL_SENDING is off", async () => {
    const env = { ...h.env, APP_ENV: "production", EMAIL_SENDING: "off", RESEND_API_KEY: "re_test", EMAIL_FROM: "login@example.com" };
    const realFetch = globalThis.fetch;
    let called = false;
    globalThis.fetch = (async () => {
      called = true;
      return new Response("{}");
    }) as typeof fetch;
    try {
      await expect(sendCode(env, "a@b.co", "123456")).rejects.toBeInstanceOf(EmailUnavailable);
      expect(called).toBe(false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe("user isolation", () => {
  // Every test signs in from the same local IP; start this block with a fresh per-IP code budget.
  beforeAll(async () => {
    await h.db.prepare("DELETE FROM rate_limits WHERE key LIKE 'code:ip:%'").run();
  });

  it("forUser refuses SQL without the user_id = ?1 filter", () => {
    expect(() => forUser(h.db, "u1").prepare("SELECT * FROM sessions")).toThrow(/user_id = \?1/);
    expect(() => forUser(h.db, "u1").prepare("SELECT * FROM sessions WHERE user_id = ?2")).toThrow();
    expect(() => forUser(h.db, "u1").prepare("INSERT INTO reviews (user_id, id) VALUES (?1, ?2)")).not.toThrow();
    expect(() => forUser(h.db, "u1").prepare("INSERT INTO reviews (id, user_id) VALUES (?1, ?2)")).toThrow();
    expect(() => forUser(h.db, "u1").prepare("INSERT INTO reviews (user_id, id) VALUES (?2, ?1)")).toThrow();
  });

  it("forUser only returns the signed-in user's rows", async () => {
    await h.signIn("iso-a@example.com");
    await h.signIn("iso-b@example.com");
    const a = await h.db.prepare("SELECT id FROM users WHERE email = 'iso-a@example.com'").first<{ id: string }>();
    const rows = await forUser(h.db, a!.id).prepare("SELECT user_id FROM ba_session WHERE user_id = ?1").all<{ user_id: string }>();
    expect(rows.results.length).toBeGreaterThan(0);
    expect(rows.results.every((r) => r.user_id === a!.id)).toBe(true);
  });

  it("one user's session never returns another user's profile", async () => {
    const ca = await h.signIn("p-a@example.com");
    const cb = await h.signIn("p-b@example.com");
    expect((await h.call("/api/me", { cookie: ca })).json.user.email).toBe("p-a@example.com");
    expect((await h.call("/api/me", { cookie: cb })).json.user.email).toBe("p-b@example.com");
  });
});
