/**
 * Better Auth on Workers + D1 with the email-code plugin (decision 0027, supersedes 0007).
 * The rules from 0007 are kept: 6-digit code from rejection sampling, stored only as an HMAC,
 * 10 min expiry, 5 tries; session token stored only as SHA-256; cookie __Host-session, 30 days.
 */
import { createKyselyAdapter, kyselyAdapter } from "@better-auth/kysely-adapter";
import { betterAuth, type BetterAuthOptions, type DBAdapter } from "better-auth";
import { emailOTP } from "better-auth/plugins/email-otp";
import { hmac, randomCode, sha256 } from "./crypto.ts";
import { type Env, isLocal } from "./env.ts";
import { sendCode } from "./mail.ts";

export const RULES = {
  codeTtlSec: 10 * 60,
  maxAttempts: 5,
  sessionTtlSec: 30 * 24 * 60 * 60,
} as const;
export const SESSION_COOKIE = "__Host-session";

export function authSecret(env: Env): string {
  if (env.AUTH_SECRET) return env.AUTH_SECRET;
  if (isLocal(env)) return "local-development-only-secret-0000";
  throw new Error("AUTH_SECRET is not set");
}

type Where = { field: string; value: unknown; operator?: string; connector?: string };

/**
 * Wraps the D1 adapter so the session table only ever holds a SHA-256 of the session token.
 * Better Auth writes and looks up sessions by `token`; we hash it on the way in and give the
 * caller back the raw token it asked with, so cookies keep working.
 */
export function hashSessionTokens(adapter: DBAdapter): DBAdapter {
  const hashWhere = async (where: Where[] | undefined) => {
    let raw: string | undefined;
    const out = await Promise.all(
      (where ?? []).map(async (w) => {
        if (w.field !== "token") return w;
        if (typeof w.value === "string") {
          raw = w.value;
          return { ...w, value: await sha256(w.value) };
        }
        if (Array.isArray(w.value)) return { ...w, value: await Promise.all(w.value.map((v) => sha256(String(v)))) };
        return w;
      }),
    );
    return { where: out, raw };
  };
  const restore = <T>(row: T, raw: string | undefined): T =>
    raw && row && typeof row === "object" && "token" in row ? { ...row, token: raw } : row;
  const isSession = (model: string) => model === "session";

  // Loose view of the adapter: the wrapper only rewrites `token` values and passes everything else through.
  type Call = { model: string; where?: Where[]; data?: Record<string, unknown>; [k: string]: unknown };
  const inner = adapter as unknown as Record<string, (d: Call) => Promise<unknown>>;
  const passWhere = (name: string, keepRaw: boolean) => async (d: Call) => {
    if (!isSession(d.model)) return inner[name]!(d);
    const { where, raw } = await hashWhere(d.where);
    const out = await inner[name]!({ ...d, where });
    if (!keepRaw) return out;
    return Array.isArray(out) ? out.map((r) => restore(r, raw)) : restore(out, raw);
  };
  const wrapped = {
    ...adapter,
    async create(d: Call) {
      if (!isSession(d.model) || typeof d.data?.token !== "string") return inner.create!(d);
      const raw = d.data.token;
      return restore(await inner.create!({ ...d, data: { ...d.data, token: await sha256(raw) } }), raw);
    },
    findOne: passWhere("findOne", true),
    findMany: passWhere("findMany", true),
    update: passWhere("update", true),
    count: passWhere("count", false),
    updateMany: passWhere("updateMany", false),
    delete: passWhere("delete", false),
    deleteMany: passWhere("deleteMany", false),
  };
  return wrapped as unknown as DBAdapter;
}

/** Better Auth swallows errors from the send callback, so each request records them here. */
export type MailOutcome = { error?: unknown };

function options(env: Env, baseURL: string, mail: MailOutcome) {
  const secret = authSecret(env);
  return {
    appName: "KM Training Center",
    baseURL,
    basePath: "/api/auth/ba",
    secret,
    telemetry: { enabled: false },
    emailAndPassword: { enabled: false },
    user: {
      modelName: "users",
      fields: { name: "display_name", emailVerified: "email_verified", createdAt: "ba_created_at", updatedAt: "updated_at" },
      additionalFields: {
        // Existing integer-millisecond columns, kept for the account export and other code.
        createdAtMs: { type: "number", fieldName: "created_at", required: false, input: false, returned: false, defaultValue: () => Date.now() },
        lastSeenAtMs: { type: "number", fieldName: "last_seen_at", required: false, input: false, returned: false, defaultValue: () => Date.now() },
      },
    },
    session: {
      modelName: "ba_session",
      fields: { userId: "user_id", expiresAt: "expires_at", ipAddress: "ip_address", userAgent: "user_agent", createdAt: "created_at", updatedAt: "updated_at" },
      expiresIn: RULES.sessionTtlSec,
      updateAge: 24 * 60 * 60,
    },
    account: {
      modelName: "ba_account",
      fields: {
        accountId: "account_id",
        providerId: "provider_id",
        userId: "user_id",
        accessToken: "access_token",
        refreshToken: "refresh_token",
        idToken: "id_token",
        accessTokenExpiresAt: "access_token_expires_at",
        refreshTokenExpiresAt: "refresh_token_expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
    },
    verification: {
      modelName: "ba_verification",
      fields: { expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at" },
    },
    // Our own routes (src/worker/auth.ts) apply the 0007 limits; Better Auth's handler is not mounted.
    rateLimit: { enabled: false },
    advanced: {
      useSecureCookies: false, // keeps the name exactly __Host-session (Secure is set below)
      cookies: { session_token: { name: SESSION_COOKIE, attributes: { secure: true, httpOnly: true, sameSite: "lax", path: "/" } } },
      ipAddress: { disableIpTracking: true },
      database: { generateId: () => crypto.randomUUID() },
    },
    databaseHooks: {
      session: { create: { before: async (s) => ({ data: { ...s, ipAddress: null, userAgent: null } }) } },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: RULES.codeTtlSec,
        allowedAttempts: RULES.maxAttempts,
        generateOTP: () => randomCode(),
        storeOTP: { hash: (otp) => hmac(secret, `otp:${otp}`) },
        sendVerificationOTP: async ({ email, otp }) => {
          try {
            await sendCode(env, email, otp);
          } catch (e) {
            mail.error = e; // read by /request-code, which answers 503 email_unavailable
          }
        },
      }),
    ],
  } satisfies BetterAuthOptions;
}

export async function createAuth(env: Env, baseURL: string, mail: MailOutcome = {}) {
  const base = options(env, baseURL, mail);
  const { kysely } = await createKyselyAdapter({ ...base, database: env.DB as never });
  if (!kysely) throw new Error("D1 dialect unavailable");
  const d1 = kyselyAdapter(kysely, { type: "sqlite", transaction: false });
  return betterAuth({ ...base, database: (o: BetterAuthOptions) => hashSessionTokens(d1(o)) });
}
export type Auth = Awaited<ReturnType<typeof createAuth>>;
