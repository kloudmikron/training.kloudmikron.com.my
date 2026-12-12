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

export const DOMAIN = "Design Secure Architectures";

export async function openExams(page: Page) {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Exams" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Exam practice/ })).toBeVisible();
}

/** Answers the question on screen: the first option, or the first N for "Choose N answers". */
export async function answerCurrent(page: Page) {
  const radios = page.getByRole("main").getByRole("radio");
  if (await radios.count()) return radios.first().check();
  const n = Number((await page.getByText(/Choose \d answers/).textContent())!.match(/Choose (\d)/)![1]);
  const boxes = page.getByRole("main").getByRole("group").getByRole("checkbox");
  for (let i = 0; i < n; i++) await boxes.nth(i).check();
}

export async function startDrill(page: Page, { count = "10", timed = false } = {}) {
  await page.getByLabel("Domain", { exact: true }).selectOption({ label: DOMAIN });
  await page.getByLabel("Questions", { exact: true }).selectOption(count);
  await page.getByLabel("Use a timer").setChecked(timed);
  await page.getByRole("button", { name: "Start drill" }).click();
  await expect(page).toHaveURL(/\/exams\/[^/]+$/);
  // A new page: focus goes to its h1, as on every page change.
  await expect(page.getByRole("heading", { level: 1, name: /SAA-C03 drill/ })).toBeFocused();
  await expect(page.getByRole("heading", { name: `Question 1 of ${count}` })).toBeVisible();
}
