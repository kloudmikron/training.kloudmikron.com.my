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

export async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByLabel("6-digit code").fill(await latestCode(page, email));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("signed-in-as")).toHaveText(`Signed in as ${email}`);
}
