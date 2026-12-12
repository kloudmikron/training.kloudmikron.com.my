import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail } from "./helpers.ts";

// Installable app, no offline yet (decision 0020).

test("the page links a valid manifest and its icons load", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBe("/manifest.webmanifest");
  const res = await request.get(href!);
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m).toMatchObject({ name: "KM Training Center", short_name: "KM Training", start_url: "/", display: "standalone" });
  for (const icon of m.icons) {
    const r = await request.get(icon.src);
    expect(r.ok(), icon.src).toBe(true);
    expect(r.headers()["content-type"]).toContain("image/png");
  }
  expect((await request.get("/icons/apple-touch-icon.png")).ok()).toBe(true);
});

test("Chrome's own manifest parser loads it without errors", async ({ page }) => {
  await page.goto("/");
  const cdp = await page.context().newCDPSession(page);
  const r = await cdp.send("Page.getAppManifest");
  expect(r.url).toMatch(/\/manifest\.webmanifest$/); // empty when the manifest can't be fetched
  expect(r.data?.length).toBeGreaterThan(0);
  expect(r.errors).toEqual([]);
});

test("Account offers Install app when the browser allows it, and hands over to the browser's dialog", async ({ page }) => {
  await signIn(page, uniqueEmail("pwa-install"));
  await page.getByRole("link", { name: "Account" }).click();
  await expect(page.getByTestId("install-app")).toHaveCount(0); // headless Chromium never offers install

  // Stand in for the browser: fire a prompt event the way Chromium does when the site is installable.
  await page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & Record<string, unknown>;
    e.prompt = async () => { (window as unknown as Record<string, boolean>).__prompted = true; };
    e.userChoice = Promise.resolve({ outcome: "accepted" });
    window.dispatchEvent(e);
  });
  await page.getByRole("button", { name: "Install app" }).click();
  expect(await page.evaluate(() => (window as unknown as Record<string, boolean>).__prompted)).toBe(true);

  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(page.getByText("You're using the installed app.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Install app" })).toHaveCount(0);
});

test.describe("iPhone", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });

  test("Account shows the Add to Home Screen steps instead of a button", async ({ page }) => {
    await signIn(page, uniqueEmail("pwa-ios"));
    await page.getByRole("link", { name: "Account" }).click();
    await expect(page.getByTestId("install-app")).toContainText("tap Share, then Add to Home Screen");
    await expect(page.getByRole("button", { name: "Install app" })).toHaveCount(0);
  });
});
