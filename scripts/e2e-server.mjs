// Starts a dev server on a fresh, migrated local D1 for Playwright. Local only.
import { spawn, execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { resolve } from "node:path";

const path = resolve(".local/e2e-state");
rmSync(path, { recursive: true, force: true });
execSync(`npx wrangler d1 migrations apply training-kloudmikron-com-my --local --persist-to "${path}"`, { stdio: "inherit", env: { ...process.env, CI: "1" } });
const port = process.env.E2E_PORT ?? "5174";
// --bypass-lock: the e2e server uses its own state folder, so it can run next to a normal dev server.
spawn(`npx vite --port ${Number(port)} --strictPort --bypass-lock`, { stdio: "inherit", shell: true, env: { ...process.env, CF_PERSIST_PATH: path } });
