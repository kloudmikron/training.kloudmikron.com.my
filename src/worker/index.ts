import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { accountRoutes } from "./account.ts";
import { authRoutes, loadUser, requireUser } from "./auth.ts";
import { cardRoutes } from "./cards.ts";
import { type AppEnv, type Env, isLocal } from "./env.ts";
import { examRoutes, sweepExpired } from "./exams.ts";

export const app = new Hono<AppEnv>().basePath("/api");

app.use("*", secureHeaders({ contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }));
app.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  // CSRF: state-changing requests must be JSON from our own origin.
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    const origin = c.req.header("Origin");
    if (origin && new URL(origin).host !== new URL(c.req.url).host) return c.json({ error: "bad_origin" }, 403);
    if (!c.req.header("Content-Type")?.startsWith("application/json")) return c.json({ error: "json_required" }, 415);
  }
  await next();
});
app.use("*", loadUser);

app.get("/health", (c) => c.json({ ok: true }));
app.route("/auth", authRoutes);
app.get("/me", requireUser, (c) => c.json({ user: c.get("user") }));
app.route("/me", accountRoutes);
app.route("/cards", cardRoutes);
app.route("/exams", examRoutes);

// Local development only: read the last code "emailed" to an address. 404 everywhere else.
// Needs both a local APP_ENV and a localhost request, so a mis-set deploy can't expose codes.
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
app.get("/dev/outbox", async (c) => {
  if (!isLocal(c.env) || !localHosts.has(new URL(c.req.url).hostname)) return c.json({ error: "not_found" }, 404);
  const email = (c.req.query("email") ?? "").trim().toLowerCase();
  const row = await c.env.DB.prepare("SELECT code FROM dev_outbox WHERE email = ?1 ORDER BY id DESC LIMIT 1").bind(email).first<{ code: string }>();
  return row ? c.json({ code: row.code }) : c.json({ error: "not_found" }, 404);
});

app.notFound((c) => c.json({ error: "not_found" }, 404));
app.onError((err, c) => {
  console.error("unhandled error:", err.message); // message only: no request bodies or emails in logs
  return c.json({ error: "server_error" }, 500);
});

export default {
  fetch: app.fetch,
  // Cron (wrangler.jsonc triggers): auto-submit exam attempts whose time ran out (plan D17).
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(sweepExpired(env.DB, Date.now()).then((n) => n && console.log(`auto-submitted ${n} exam attempts`)));
  },
} satisfies ExportedHandler<Env>;
