import { Hono, type Context, type MiddlewareHandler } from "hono";
import { deleteCookie } from "hono/cookie";
import { z } from "zod";
import { createAuth, type MailOutcome, RULES, SESSION_COOKIE } from "./better-auth.ts";
import { sha256 } from "./crypto.ts";
import type { AppEnv, Env, User } from "./env.ts";
import { EmailUnavailable } from "./mail.ts";
import { hit } from "./ratelimit.ts";

/** Passcode rules from decision 0007, kept under Better Auth (decision 0027). */
export const AUTH = {
  codeTtlMs: RULES.codeTtlSec * 1000,
  maxAttempts: RULES.maxAttempts,
  resendCooldownMs: 60_000,
  sessionTtlMs: RULES.sessionTtlSec * 1000,
  codesPerEmailPerHour: 5,
  codesPerIpPerHour: 20,
  verifiesPerIpPer10Min: 30,
} as const;
export { SESSION_COOKIE };

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
const requestSchema = z.object({ email: emailSchema, turnstileToken: z.string().max(2048).optional() }).strict();
const verifySchema = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/) }).strict();

const ip = (c: Context) => c.req.header("CF-Connecting-IP") ?? "local";
const auth = (c: Context<AppEnv>, mail?: MailOutcome) => createAuth(c.env, new URL(c.req.url).origin, mail);
const otpIdentifier = (email: string) => `sign-in-otp-${email}`;

async function turnstileOk(env: Env, token: string | undefined, remoteIp: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return env.APP_ENV !== "production"; // production fails closed
  if (!token) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: remoteIp }),
  });
  return res.ok && ((await res.json()) as { success?: boolean }).success === true;
}

/** Copies Set-Cookie headers from a Better Auth response onto ours. */
function passCookies(c: Context, headers: Headers | undefined) {
  for (const value of headers?.getSetCookie?.() ?? []) c.header("Set-Cookie", value, { append: true });
}

const errorCode = (e: unknown): string | undefined =>
  e && typeof e === "object" && "body" in e ? ((e as { body?: { code?: string } }).body?.code ?? undefined) : undefined;

/** Loads the signed-in user (or null) from the session cookie. */
export const loadUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set("user", null);
  if (c.req.header("Cookie")?.includes(SESSION_COOKIE)) {
    const s = await (await auth(c)).api.getSession({ headers: c.req.raw.headers, query: { disableRefresh: true } }).catch(() => null);
    if (s?.user) c.set("user", { id: s.user.id, email: s.user.email, displayName: s.user.name || null });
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
    const emailKey = await sha256(email);
    const wait =
      (await hit(db, `code:cool:${emailKey}`, 1, AUTH.resendCooldownMs / 1000, now)) ||
      (await hit(db, `code:email:${emailKey}`, AUTH.codesPerEmailPerHour, 3600, now)) ||
      (await hit(db, `code:ip:${await sha256(ip(c))}`, AUTH.codesPerIpPerHour, 3600, now));
    if (wait) return c.json({ error: "rate_limited", retryAfter: wait }, 429);

    const mail: MailOutcome = {};
    await (await auth(c, mail)).api.sendVerificationOTP({ body: { email, type: "sign-in" } });
    if (mail.error instanceof EmailUnavailable) return c.json({ error: "email_unavailable" }, 503);
    if (mail.error) throw mail.error;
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

    const a = await auth(c);
    let result: { headers: Headers; response: { user: { id: string; email: string; name: string } } };
    try {
      result = (await a.api.signInEmailOTP({ body: { email, otp: code }, headers: c.req.raw.headers, returnHeaders: true })) as typeof result;
    } catch (e) {
      const why = errorCode(e);
      if (why === "INVALID_OTP") {
        const row = await db.prepare("SELECT value FROM ba_verification WHERE identifier = ?1").bind(otpIdentifier(email)).first<{ value: string }>();
        const used = row ? Number(row.value.slice(row.value.lastIndexOf(":") + 1)) : AUTH.maxAttempts;
        const attemptsLeft = Math.max(0, AUTH.maxAttempts - used);
        return c.json(row ? { error: "invalid_code", attemptsLeft } : { error: "invalid_code" }, 400);
      }
      if (why === "OTP_EXPIRED" || why === "TOO_MANY_ATTEMPTS") {
        await db.prepare("DELETE FROM ba_verification WHERE identifier = ?1").bind(otpIdentifier(email)).run();
        return c.json({ error: "invalid_code" }, 400);
      }
      throw e;
    }
    const u = result.response.user;
    // A used code ends the resend cool-down, as when the old login_codes row was deleted.
    await db.batch([
      db.prepare("UPDATE users SET last_seen_at = ?2 WHERE id = ?1").bind(u.id, now),
      db.prepare("DELETE FROM rate_limits WHERE key = ?1").bind(`code:cool:${await sha256(email)}`),
    ]);
    passCookies(c, result.headers);
    const out: User = { id: u.id, email: u.email, displayName: u.name || null };
    return c.json({ user: out });
  })
  .post("/logout", async (c) => {
    if (c.req.header("Cookie")?.includes(SESSION_COOKIE)) {
      const res = await (await auth(c)).api.signOut({ headers: c.req.raw.headers, returnHeaders: true }).catch(() => null);
      passCookies(c, res?.headers);
    }
    deleteCookie(c, SESSION_COOKIE, { path: "/", secure: true });
    return c.json({ ok: true });
  });
