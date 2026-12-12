import { expect, test } from "@playwright/test";

const bg = (page: import("@playwright/test").Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const IVORY = "rgb(247, 243, 237)";
const CHARCOAL = "rgb(22, 24, 22)";

test.describe("theme", () => {
  test.use({ colorScheme: "light" });

  test("follows the device by default, and a manual choice persists across reloads", async ({ page }) => {
    await page.goto("/");
    const group = page.getByRole("group", { name: "Theme" });
    await expect(group.getByRole("radio", { name: "Match device" })).toBeChecked();
    expect(await bg(page)).toBe(IVORY);

    await group.getByText("Dark", { exact: true }).click();
    await expect(group.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(await bg(page)).toBe(CHARCOAL);

    await page.reload();
    await expect(page.getByRole("group", { name: "Theme" }).getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(await bg(page)).toBe(CHARCOAL);

    await page.getByRole("group", { name: "Theme" }).getByText("Match device").click();
    expect(await bg(page)).toBe(IVORY);
    await page.reload();
    expect(await bg(page)).toBe(IVORY);
  });

  test("forced light wins over a dark device", async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: "dark" });
    const page = await ctx.newPage();
    await page.goto("/");
    expect(await bg(page)).toBe(CHARCOAL);
    await page.getByRole("group", { name: "Theme" }).getByText("Light", { exact: true }).click();
    expect(await bg(page)).toBe(IVORY);
    await ctx.close();
  });

  test("the switch works from the keyboard", async ({ page }) => {
    await page.goto("/");
    const system = page.getByRole("radio", { name: "Match device" });
    await system.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(await bg(page)).toBe(CHARCOAL);
  });
});
