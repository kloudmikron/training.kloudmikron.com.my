/** Runs the real Worker app against a throwaway local D1 (workerd via wrangler's platform proxy). */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { getPlatformProxy } from "wrangler";
import { app } from "../../src/worker/index.ts";
import type { Env } from "../../src/worker/env.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));

export async function startHarness(vars: Partial<Env> = {}) {
  const proxy = await getPlatformProxy<Env>({ configPath: join(root, "wrangler.jsonc"), environment: "dev", persist: false });
  const db = proxy.env.DB;
  for (const f of readdirSync(join(root, "migrations")).filter((n) => n.endsWith(".sql")).sort()) {
    const sql = readFileSync(join(root, "migrations", f), "utf8").replace(/--.*$/gm, "");
    for (const stmt of sql.split(";").map((s) => s.trim()).filter(Boolean)) await db.prepare(stmt).run();
  }
  const env: Env = { ...proxy.env, APP_ENV: "test", ...vars };
  const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

  async function call(path: string, init: { method?: string; body?: unknown; cookie?: string; headers?: Record<string, string> } = {}) {
    const headers: Record<string, string> = { ...init.headers };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    if (init.cookie) headers.Cookie = init.cookie;
    const res = await app.fetch(
      new Request(`http://localhost${path}`, { method: init.method ?? (init.body !== undefined ? "POST" : "GET"), headers, body: init.body !== undefined ? JSON.stringify(init.body) : undefined }),
      env,
      ctx,
    );
    const text = await res.text();
    return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
  }

  /** Full passcode sign-in; returns the session cookie header value. */
  async function signIn(email: string): Promise<string> {
    const r = await call("/api/auth/request-code", { body: { email } });
    if (r.status !== 200) throw new Error(`request-code ${r.status}`);
    const { json } = await call(`/api/dev/outbox?email=${encodeURIComponent(email)}`);
    const v = await call("/api/auth/verify", { body: { email, code: json.code } });
    const set = v.headers.get("Set-Cookie") ?? "";
    return set.split(";")[0]!;
  }

  return { env, db, call, signIn, dispose: () => proxy.dispose() };
}
