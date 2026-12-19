import { expect, test, type Page } from "@playwright/test";
import { openExams, signIn, uniqueEmail } from "./helpers.ts";

/** Elements whose right edge sticks out past the viewport. */
async function overflowing(page: Page) {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    return [...document.querySelectorAll("main *")]
      .filter((el) => (el as HTMLElement).offsetParent !== null && el.getBoundingClientRect().right > w + 1)
      .map((el) => `${el.tagName.toLowerCase()}.${(el as HTMLElement).className}`.slice(0, 120));
  });
}

for (const width of [320, 390]) {
  test(`home screens fit a ${width}px phone with everything unfolded`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page, uniqueEmail("layout"));
    await expect(page.getByTestId("today")).toBeVisible();
    expect(await overflowing(page)).toEqual([]);

    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Account" }).click();
    await expect(page.getByLabel("New cards per day")).toBeVisible();
    await page.getByTestId("card-services").locator("summary").click();
    await expect(page.getByRole("checkbox", { name: "Amazon S3", exact: true })).toBeVisible();
    expect(await overflowing(page)).toEqual([]);

    await openExams(page);
    await page.getByText("How it works").click();
    await expect(page.getByRole("combobox", { name: "Domain" })).toBeVisible();
    expect(await overflowing(page)).toEqual([]);
  });
}

for (const [width, height] of [
  [360, 640],
  [390, 844],
] as const) {
  test(`study screen fits a ${width}×${height} phone without scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await signIn(page, uniqueEmail("fit"));
    await page.getByRole("button", { name: /^Start studying.*All SAA-C03 cards/ }).click();
    await expect(page.getByTestId("card-front")).toBeVisible();
    for (const step of ["front", "back"]) {
      if (step === "back") await page.getByRole("button", { name: "Tap to flip" }).click();
      const pageScrolls = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1);
      expect(pageScrolls, `${step}: the page scrolls`).toBe(false);
      for (const name of ["Not yet", "Got it", "Tap to flip"]) await expect(page.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId("flash-card")).toBeInViewport({ ratio: 1 });
      expect(await overflowing(page)).toEqual([]);
    }
  });
}
