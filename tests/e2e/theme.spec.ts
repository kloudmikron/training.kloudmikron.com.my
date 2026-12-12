import { expect, test, type Page } from "@playwright/test";
import { openAccount, signIn, uniqueEmail } from "./helpers.ts";

const bg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const IVORY = "rgb(247, 243, 237)";
const CHARCOAL = "rgb(22, 24, 22)";

/** The theme switch lives in Account settings, so every test signs in first. */
async function account(page: Page) {
  const email = uniqueEmail("theme");
  await signIn(page, email);
  await openAccount(page, email);
  return page.getByRole("group", { name: "Theme" });
}

test.describe("theme", () => {
  test.use({ colorScheme: "light" });

  test("is not in the footer", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("contentinfo").getByRole("group", { name: "Theme" })).toHaveCount(0);
  });

  test("follows the device by default, and a manual choice persists across reloads", async ({ page }) => {
    const group = await account(page);
    await expect(group.getByRole("radio", { name: "Match device" })).toBeChecked();
    expect(await bg(page)).toBe(IVORY);

    await group.getByTitle("Dark").click();
    await expect(group.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(await bg(page)).toBe(CHARCOAL);

    await page.reload();
    await expect(page.getByRole("group", { name: "Theme" }).getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(await bg(page)).toBe(CHARCOAL);

    await page.getByRole("group", { name: "Theme" }).getByTitle("Match device").click();
    expect(await bg(page)).toBe(IVORY);
    await page.reload();
    expect(await bg(page)).toBe(IVORY);
  });

  test("forced light wins over a dark device", async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: "dark" });
    const page = await ctx.newPage();
    const group = await account(page);
    expect(await bg(page)).toBe(CHARCOAL);
    await group.getByTitle("Light").click();
    expect(await bg(page)).toBe(IVORY);
    await ctx.close();
  });

  test("the switch works from the keyboard", async ({ page }) => {
    await account(page);
    await page.getByRole("radio", { name: "Match device" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(await bg(page)).toBe(CHARCOAL);
  });
});
