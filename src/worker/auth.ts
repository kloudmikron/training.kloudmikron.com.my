import { Hono, type Context, type MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { hmac, randomCode, randomToken, safeEqual, sha256 } from "./crypto.ts";
import { type AppEnv, type Env, isLocal, type User } from "./env.ts";
import { EmailUnavailable, sendCode } from "./mail.ts";
import { hit } from "./ratelimit.ts";

/** Plan D7 passcode rules. */
export const AUTH = {
  codeTtlMs: 10 * 60_000,
  maxAttempts: 5,
  resendCooldownMs: 60_000,
  sessionTtlMs: 30 * 24 * 60 * 60_000,
  codesPerEmailPerHour: 5,
  codesPerIpPerHour: 20,
  verifiesPerIpPer10Min: 30,
} as const;
export const SESSION_COOKIE = "__Host-session";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
const requestSchema = z.object({ email: emailSchema, turnstileToken: z.string().max(2048).optional() }).strict();
const verifySchema = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/) }).strict();

function secret(env: Env): string {
  if (env.AUTH_SECRET) return env.AUTH_SECRET;
  if (isLocal(env)) return "local-development-only-secret";
  throw new Error("AUTH_SECRET is not set");
}

const ip = (c: Context) => c.req.header("CF-Connecting-IP") ?? "local";

async function turnstileOk(env: Env, token: string | undefined, remoteIp: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return env.APP_ENV !== "production"; // production fails closed
  if (!token) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: remoteIp }),
  });
  return res.ok && ((await res.json()) as { success?: boolean }).success === true;
}

/** Loads the signed-in user (or null) from the session cookie. */
export const loadUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set("user", null);
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const row = await c.env.DB.prepare(
      "SELECT u.id, u.email, u.display_name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?1 AND s.expires_at > ?2",
    )
      .bind(await sha256(token), Date.now())
      .first<{ id: string; email: string; display_name: string | null }>();
    if (row) c.set("user", { id: row.id, email: row.email, displayName: row.display_name });
  }
  await next();
};

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get("user")) return c.json({ error: "unauthenticated" }, 401);
  await next();
};

export const authRoutes = new Hono<AppEnv>()
  .post("/request-code", async (c) => {
    const body = requestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "invalid_input" }, 400);
    const { email, turnstileToken } = body.data;
    const db = c.env.DB;
    if (!(await turnstileOk(c.env, turnstileToken, ip(c)))) return c.json({ error: "challenge_failed" }, 400);

    const now = Date.now();
    const existing = await db.prepare("SELECT last_sent_at FROM login_codes WHERE email = ?1").bind(email).first<{ last_sent_at: number }>();
    if (existing && now - existing.last_sent_at < AUTH.resendCooldownMs)
      return c.json({ error: "rate_limited", retryAfter: Math.ceil((existing.last_sent_at + AUTH.resendCooldownMs - now) / 1000) }, 429);
    const wait =
      (await hit(db, `code:email:${await sha256(email)}`, AUTH.codesPerEmailPerHour, 3600, now)) ||
      (await hit(db, `code:ip:${await sha256(ip(c))}`, AUTH.codesPerIpPerHour, 3600, now));
    if (wait) return c.json({ error: "rate_limited", retryAfter: wait }, 429);

    const code = randomCode();
    await db
      .prepare(
        "INSERT INTO login_codes (email, code_hash, expires_at, attempts, last_sent_at) VALUES (?1, ?2, ?3, 0, ?4) " +
          "ON CONFLICT(email) DO UPDATE SET code_hash = ?2, expires_at = ?3, attempts = 0, last_sent_at = ?4",
      )
      .bind(email, await hmac(secret(c.env), `${email}:${code}`), now + AUTH.codeTtlMs, now)
      .run();
    try {
      await sendCode(c.env, email, code);
    } catch (e) {
      if (e instanceof EmailUnavailable) return c.json({ error: "email_unavailable" }, 503);
      throw e;
    }
    // Same answer whether or not an account exists for this email.
    return c.json({ ok: true });
  })
  .post("/verify", async (c) => {
    const body = verifySchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "invalid_input" }, 400);
    const { email, code } = body.data;
    const db = c.env.DB;
    const now = Date.now();
    const wait = await hit(db, `verify:ip:${await sha256(ip(c))}`, AUTH.verifiesPerIpPer10Min, 600, now);
    if (wait) return c.json({ error: "rate_limited", retryAfter: wait }, 429);

    const row = await db
      .prepare("SELECT code_hash, expires_at, attempts FROM login_codes WHERE email = ?1")
      .bind(email)
      .first<{ code_hash: string; expires_at: number; attempts: number }>();
    if (!row || row.expires_at <= now || row.attempts >= AUTH.maxAttempts) {
      if (row) await db.prepare("DELETE FROM login_codes WHERE email = ?1").bind(email).run();
      return c.json({ error: "invalid_code" }, 400);
    }
    if (!safeEqual(row.code_hash, await hmac(secret(c.env), `${email}:${code}`))) {
      await db.prepare("UPDATE login_codes SET attempts = attempts + 1 WHERE email = ?1").bind(email).run();
      return c.json({ error: "invalid_code", attemptsLeft: AUTH.maxAttempts - row.attempts - 1 }, 400);
    }
    await db.prepare("DELETE FROM login_codes WHERE email = ?1").bind(email).run();

    let user = await db.prepare("SELECT id, email, display_name FROM users WHERE email = ?1").bind(email).first<{ id: string; email: string; display_name: string | null }>();
    if (!user) {
      user = { id: crypto.randomUUID(), email, display_name: null };
      await db.prepare("INSERT INTO users (id, email, display_name, created_at, last_seen_at) VALUES (?1, ?2, NULL, ?3, ?3)").bind(user.id, email, now).run();
    } else {
      await db.prepare("UPDATE users SET last_seen_at = ?2 WHERE id = ?1").bind(user.id, now).run();
    }
    const token = randomToken();
    await db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)").bind(await sha256(token), user.id, now, now + AUTH.sessionTtlMs).run();
    setCookie(c, SESSION_COOKIE, token, { path: "/", secure: true, httpOnly: true, sameSite: "Lax", maxAge: AUTH.sessionTtlMs / 1000 });
    const out: User = { id: user.id, email: user.email, displayName: user.display_name };
    return c.json({ user: out });
  })
  .post("/logout", async (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?1").bind(await sha256(token)).run();
    deleteCookie(c, SESSION_COOKIE, { path: "/", secure: true });
    return c.json({ ok: true });
  });
