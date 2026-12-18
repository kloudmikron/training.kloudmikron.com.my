import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { answerCurrent, latestCode, openExams, signIn, startDrill, uniqueEmail } from "../e2e/helpers.ts";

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

      await page.getByRole("button", { name: /^Start studying.*All SAA-C03 cards/ }).click();
      await expect(page.getByTestId("card-front")).toBeVisible();
      // Scan the settled question too, not a frame of its fade-in.
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
      expect(await scan(page)).toEqual([]);
      await page.getByRole("button", { name: "Tap to flip" }).click();
      await expect(page.getByTestId("card-back")).toBeVisible();
      // Scan the settled answer, not a frame of its 180 ms fade-in.
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
      expect(await scan(page)).toEqual([]);

      await page.getByRole("link", { name: "Back to decks" }).click();
      await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
      await page.getByText("Study one topic").click();
      await page.getByRole("button", { name: "Study Design Secure Architectures" }).click();
      await expect(page.getByRole("heading", { name: "Replace your current session?" })).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await page.getByRole("button", { name: "Keep current session" }).click();

      await page.getByText("Study one service", { exact: true }).click();
      await expect(page.getByRole("combobox", { name: "Service" })).toBeVisible();
      expect(await scan(page)).toEqual([]);

      await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Account" }).click();
      await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
      await expect(page.getByLabel("New cards per day")).toBeVisible();
      expect(await scan(page)).toEqual([]);

      await page.getByRole("button", { name: "Reset progress" }).click();
      await expect(page.getByRole("heading", { name: "Reset all flash card progress?" })).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await page.getByRole("button", { name: "Cancel" }).click();

      // With the browser offering install, the Install app section shows (decision 0020).
      await page.evaluate(() => {
        const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & Record<string, unknown>;
        e.prompt = async () => {};
        e.userChoice = Promise.resolve({ outcome: "dismissed" });
        window.dispatchEvent(e);
      });
      await expect(page.getByRole("button", { name: "Install app" })).toBeVisible();
      expect(await scan(page)).toEqual([]);

      await page.getByRole("button", { name: "Delete my account" }).click();
      await expect(page.getByRole("heading", { name: "Delete your account?" })).toBeVisible();
      expect(await scan(page)).toEqual([]);
    });

    test("exam home, question, navigator, review, confirm and results have no axe violations", async ({ page }) => {
      await signIn(page, uniqueEmail(`a11y-exam-${scheme}`));
      await openExams(page);
      expect(await scan(page)).toEqual([]);

      await startDrill(page, { timed: true });
      await expect(page.getByRole("timer")).toBeVisible();
      await answerCurrent(page);
      await page.getByRole("button", { name: "Flag for review" }).click();
      await expect(page.getByTestId("saved")).toBeVisible();
      await page.getByText(/All questions/).click();
      await expect(page.getByTestId("navigator")).toBeVisible();
      expect(await scan(page)).toEqual([]);

      await page.getByRole("link", { name: "Back to exams (the timer keeps running)" }).click();
      await expect(page.getByRole("heading", { name: "In progress" })).toBeVisible();
      await page.getByRole("button", { name: "Start drill" }).click();
      await expect(page.getByRole("heading", { name: "Start again?" })).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await page.getByRole("button", { name: "Keep it" }).click();
      await page.getByRole("link", { name: /^Continue SAA-C03 drill/ }).click();

      await page.getByText(/All questions/).click();
      expect(await scan(page)).toEqual([]);
      await page.getByRole("button", { name: "Review answers" }).first().click();
      await expect(page.getByRole("heading", { name: "Review your answers" })).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await page.getByRole("button", { name: "Submit exam" }).click();
      await expect(page.getByRole("heading", { name: "Submit now?" })).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await page.getByRole("button", { name: "Submit", exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: /^Results/ })).toBeVisible();
      expect(await scan(page)).toEqual([]);
    });

    test("privacy policy and terms have no axe violations", async ({ page }) => {
      for (const [path, title] of [["/about", "About KM Training Center"], ["/privacy", "Privacy policy"], ["/terms", "Terms of use"]]) {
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

for (const forced of ["light", "dark"] as const)
  test(`sign-in screen has no axe violations with the ${forced} theme chosen on an opposite device`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: forced === "dark" ? "light" : "dark" });
    const page = await ctx.newPage();
    await page.addInitScript((v) => localStorage.setItem("theme", v), forced);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", forced);
    expect(await scan(page)).toEqual([]);
    await ctx.close();
  });
