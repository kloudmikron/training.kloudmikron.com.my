import { expect, type Page } from "@playwright/test";

export const uniqueEmail = (tag: string) => `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;

/** Reads the latest code for an email from the local-only dev outbox. */
export async function latestCode(page: Page, email: string): Promise<string> {
  const r = await page.request.get(`/api/dev/outbox?email=${encodeURIComponent(email)}`);
  expect(r.ok()).toBeTruthy();
  const body = (await r.json()) as { code?: string };
  const code = body.code;
  expect(code).toMatch(/^\d{6}$/);
  return code!;
}

/**
 * Each test is its own visitor: a made-up client IP keeps the per-IP code limit
 * (20 an hour) from tripping across a whole local test run.
 */
export async function asNewVisitor(page: Page) {
  const n = () => 1 + Math.floor(Math.random() * 254);
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": `198.18.${n()}.${n()}` });
}

export async function signIn(page: Page, email: string) {
  await asNewVisitor(page);
  await page.goto("/");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByLabel("6-digit code").fill(await latestCode(page, email));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Flash cards" })).toBeVisible();
}

export async function openAccount(page: Page, email: string) {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Account" }).click();
  await expect(page.getByTestId("signed-in-as")).toHaveText(`Signed in as ${email}`);
}
