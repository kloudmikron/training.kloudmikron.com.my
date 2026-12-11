import { Hono } from "hono";
import { deleteCookie } from "hono/cookie";
import { requireUser, SESSION_COOKIE } from "./auth.ts";
import { forUser } from "./db.ts";
import type { AppEnv } from "./env.ts";

const iso = (ms: number | null) => (ms == null ? null : new Date(ms).toISOString());

/**
 * Data rights promised in the privacy policy: a copy of your data, and deleting your account.
 * Mounted at /api/me, behind requireUser.
 */
export const accountRoutes = new Hono<AppEnv>()
  .use("*", requireUser)
  .get("/export", async (c) => {
    const user = c.get("user")!;
    const db = c.env.DB;
    const profile = await db
      .prepare("SELECT email, display_name, created_at, last_seen_at FROM users WHERE id = ?1")
      .bind(user.id)
      .first<{ email: string; display_name: string | null; created_at: number; last_seen_at: number }>();
    const sessions = await forUser(db, user.id)
      .prepare("SELECT created_at, expires_at FROM sessions WHERE user_id = ?1 ORDER BY created_at")
      .all<{ created_at: number; expires_at: number }>();
    c.header("Content-Disposition", 'attachment; filename="kloudmikron-training-data.json"');
    return c.json({
      exportedAt: new Date().toISOString(),
      account: {
        id: user.id,
        email: profile?.email ?? user.email,
        displayName: profile?.display_name ?? null,
        createdAt: iso(profile?.created_at ?? null),
        lastSeenAt: iso(profile?.last_seen_at ?? null),
      },
      sessions: sessions.results.map((s) => ({ createdAt: iso(s.created_at), expiresAt: iso(s.expires_at) })),
    });
  })
  .delete("/", async (c) => {
    const user = c.get("user")!;
    const db = c.env.DB;
    // Sessions first, then any pending code for the address, then the account (one transaction).
    await db.batch([
      db.prepare("DELETE FROM sessions WHERE user_id = ?1").bind(user.id),
      db.prepare("DELETE FROM login_codes WHERE email = ?1").bind(user.email),
      db.prepare("DELETE FROM dev_outbox WHERE email = ?1").bind(user.email),
      db.prepare("DELETE FROM users WHERE id = ?1").bind(user.id),
    ]);
    deleteCookie(c, SESSION_COOKIE, { path: "/", secure: true });
    return c.json({ ok: true });
  });
