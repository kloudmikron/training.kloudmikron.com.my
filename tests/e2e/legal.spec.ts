import { expect, test } from "@playwright/test";
import { openAccount, signIn, uniqueEmail } from "./helpers.ts";

test("privacy policy and terms open without signing in, from the footer and by URL", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("KM Training Center");
  const legal = page.getByRole("navigation", { name: "Legal" });
  await legal.getByRole("link", { name: "Privacy policy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Your rights" })).toBeVisible();
  await expect(page).toHaveTitle("Privacy policy · KM Training Center");
  // The brand word is always lowercase and set in the monospace font.
  const brand = page.locator("[data-brand]").first();
  await expect(brand).toHaveText("kloudmikron");
  expect(await brand.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/mono/i);

  await legal.getByRole("link", { name: "Terms of use" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Terms of use" })).toBeVisible();
  await expect(page.getByText("Not affiliated with, endorsed by or sponsored by Amazon Web Services").first()).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  await page.getByRole("link", { name: "Back to the app" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await page.goto("/terms");
  await expect(page.getByRole("heading", { level: 1, name: "Terms of use" })).toBeVisible();
});

test("the sign-in form links to the terms and privacy policy", async ({ page }) => {
  await page.goto("/");
  const agree = page.getByTestId("agree");
  await expect(agree).toHaveText("By signing in you agree to the Terms of use and the Privacy policy.");
  await agree.getByRole("link", { name: "Terms of use" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Terms of use" })).toBeFocused();
});

test("a signed-in user can download their data", async ({ page }) => {
  const email = uniqueEmail("export");
  await signIn(page, email);
  await openAccount(page, email);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download my data" }).click()]);
  expect(download.suggestedFilename()).toBe("km-training-center-data.json");
  const data = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString("utf8")));
  expect(data.account.email).toBe(email);
});

test("deleting the account asks first, then signs out and removes it", async ({ page }) => {
  const email = uniqueEmail("delete");
  await signIn(page, email);
  await openAccount(page, email);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByRole("heading", { name: "Delete your account?" })).toBeFocused();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeFocused();

  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("button", { name: "Yes, delete my account" }).click();
  await expect(page.getByRole("status")).toHaveText("Your account has been deleted.");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeFocused();
  expect((await page.request.get("/api/me")).status()).toBe(401);
});
