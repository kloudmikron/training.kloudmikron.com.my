import { expect, test } from "@playwright/test";
import { latestCode, openAccount, signIn, uniqueEmail } from "./helpers.ts";

test("signs in with an email code, stays signed in after reload, signs out", async ({ page }) => {
  const email = uniqueEmail("e2e");
  await signIn(page, email);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Flash cards" })).toBeVisible();
  await openAccount(page, email);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("a wrong code shows an error linked to the field", async ({ page }) => {
  const email = uniqueEmail("wrong");
  await page.goto("/");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const real = await latestCode(page, email);
  await page.getByLabel("6-digit code").fill(real === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("That code is wrong or has expired");
  await expect(page.getByLabel("6-digit code")).toHaveAttribute("aria-describedby", "form-error");
});

test("the whole flow works with the keyboard only", async ({ page }) => {
  const email = uniqueEmail("kbd");
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.getByLabel("Email address").focus();
  await page.keyboard.type(email);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("6-digit code")).toBeFocused();
  await page.keyboard.type(await latestCode(page, email));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Flash cards" })).toBeFocused();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Flash cards" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Account" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Your account" })).toBeFocused();
  await page.getByRole("button", { name: "Sign out" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeFocused();
});

test("session cookie is host-only, HttpOnly and SameSite=Lax", async ({ page, context }) => {
  await signIn(page, uniqueEmail("cookie"));
  const c = (await context.cookies()).find((x) => x.name === "__Host-session");
  expect(c).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });
  expect(await page.evaluate(() => document.cookie)).not.toContain("__Host-session");
});

test("footer links to About, which shows the independence disclaimer", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("contentinfo")).toContainText("Independent study tool, not affiliated with AWS.");
  await page.getByRole("contentinfo").getByRole("link", { name: "About" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "About KM Training Center" })).toBeFocused();
  await expect(page.getByText("It does not guarantee a pass")).toBeVisible();
  await expect(page.getByTestId("disclaimer")).toHaveText(
    "Independent study tool. Not affiliated with, endorsed by or sponsored by Amazon Web Services. AWS and related marks are trademarks of Amazon.com, Inc. or its affiliates.",
  );
});
