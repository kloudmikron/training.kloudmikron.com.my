import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { latestCode, uniqueEmail } from "../e2e/helpers.ts";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const scan = async (page: Page) => (await new AxeBuilder({ page }).withTags(tags).analyze()).violations.map((v) => `${v.id}: ${v.help}`);

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });

    test("sign-in, code, error and account screens have no axe violations", async ({ page }) => {
      const email = uniqueEmail(`a11y-${scheme}`);
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
      expect(await scan(page)).toEqual([]);

      await page.getByLabel("Email address").fill(email);
      await page.getByRole("button", { name: "Send code" }).click();
      await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
      expect(await scan(page)).toEqual([]);

      const real = await latestCode(page, email);
      await page.getByLabel("6-digit code").fill(real === "000000" ? "111111" : "000000");
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      expect(await scan(page)).toEqual([]);

      await page.getByLabel("6-digit code").fill(real);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Flash cards" })).toBeVisible();
      await expect(page.getByTestId("today")).toBeVisible();
      expect(await scan(page)).toEqual([]);

      await page.getByRole("button", { name: "Study All SAA-C03 cards" }).click();
      await expect(page.getByTestId("card-front")).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await page.getByRole("button", { name: "Show answer" }).click();
      await expect(page.getByTestId("card-back")).toBeVisible();
      // Scan the settled answer, not a frame of its 180 ms fade-in.
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
      expect(await scan(page)).toEqual([]);

      await page.getByRole("link", { name: "Back to decks" }).click();
      await expect(page.getByRole("heading", { name: "Session in progress" })).toBeVisible();
      await page.getByRole("button", { name: "Study Design Secure Architectures" }).click();
      await expect(page.getByRole("heading", { name: "Replace your current session?" })).toBeVisible();
      expect(await scan(page)).toEqual([]);

      await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Account" }).click();
      await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
      expect(await scan(page)).toEqual([]);

      await page.getByRole("button", { name: "Delete my account" }).click();
      await expect(page.getByRole("heading", { name: "Delete your account?" })).toBeVisible();
      expect(await scan(page)).toEqual([]);
    });

    test("privacy policy and terms have no axe violations", async ({ page }) => {
      for (const [path, title] of [["/privacy", "Privacy policy"], ["/terms", "Terms of use"]]) {
        await page.goto(path!);
        await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
        expect(await scan(page)).toEqual([]);
      }
    });
  });
}

test("buttons and inputs meet the 24px target size and show a focus ring", async ({ page }) => {
  await page.goto("/");
  for (const el of [page.getByLabel("Email address"), page.getByRole("button", { name: "Send code" })]) {
    const box = (await el.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(24);
    await el.focus();
    const outline = await el.evaluate((n) => getComputedStyle(n).outlineStyle + getComputedStyle(n).boxShadow);
    expect(outline).not.toBe("nonenone");
  }
});
