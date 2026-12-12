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
    const row = await h.db.prepare("SELECT code_hash FROM login_codes WHERE email = ?1").bind(email).first<{ code_hash: string }>();
    expect(row!.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row!.code_hash).not.toContain(c);
    const cookie = await (async () => {
      const v = await h.call("/api/auth/verify", { body: { email, code: c } });
      return v.headers.get("Set-Cookie")!.split(";")[0]!.split("=")[1]!;
    })();
    const tokens = await h.db.prepare("SELECT token_hash FROM sessions").all<{ token_hash: string }>();
    expect(tokens.results.some((t) => t.token_hash === cookie)).toBe(false);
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
    await h.db.prepare("UPDATE login_codes SET expires_at = ?2 WHERE email = ?1").bind(email, Date.now() - 1).run();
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
      await h.db.prepare("UPDATE login_codes SET last_sent_at = 0 WHERE email = ?1").bind(email).run(); // skip cool-down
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
    await h.db.prepare("UPDATE sessions SET expires_at = 0").run();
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
    const rows = await forUser(h.db, a!.id).prepare("SELECT user_id FROM sessions WHERE user_id = ?1").all<{ user_id: string }>();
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
