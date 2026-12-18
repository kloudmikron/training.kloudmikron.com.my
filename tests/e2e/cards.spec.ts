import { expect, test, type Page } from "@playwright/test";
import { signIn, uniqueEmail } from "./helpers.ts";

const front = (page: Page) => page.getByTestId("card-front");

async function startAll(page: Page) {
  await page.getByRole("button", { name: /^Start studying.*All SAA-C03 cards/ }).click();
  await expect(page).toHaveURL(/\/study$/);
  await expect(front(page)).toBeVisible();
}

const topics = (page: Page) => page.getByText("Study one topic").click();

test("two choices only: Not yet and Got it; keys 1 and 2, Space flips", async ({ page }) => {
  await signIn(page, uniqueEmail("cards-kbd"));
  await expect(page.getByTestId("today")).toContainText("New20");
  await startAll(page);
  await expect(page.getByText("0 of 20 done")).toBeVisible();

  const first = await front(page).textContent();
  await page.locator("body").press("Space");
  await expect(page.getByTestId("card-back")).toBeFocused();
  await page.keyboard.press("Space"); // flips back to only the question
  await expect(front(page)).toBeFocused();
  await expect(page.getByTestId("card-back")).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(page.getByTestId("card-back")).toBeFocused();
  const choices = page.getByRole("group", { name: "Did you know it?" }).getByRole("button");
  await expect(choices).toHaveText(["Not yet", "Got it"]);
  await page.keyboard.press("2");
  await expect(front(page)).toBeFocused();
  await expect(front(page)).not.toHaveText(first!);
  await expect(page.getByTestId("card-back")).toHaveCount(0);

  const second = await front(page).textContent();
  await page.keyboard.press("Space");
  await page.keyboard.press("1");
  await expect(front(page)).not.toHaveText(second!);
  await expect(page.getByText("0 of 20 done")).toBeVisible(); // new cards rated Got it come back as a learning step
  await expect(front(page)).toBeFocused();
  await expect(page.getByRole("button", { name: /skip/i })).toHaveCount(0);

  await page.getByRole("link", { name: "Back to decks" }).click();
  await expect(page.getByTestId("today")).toContainText("Done2");
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
});

test("the session resumes after reload and in a second tab", async ({ page, context }) => {
  await signIn(page, uniqueEmail("cards-resume"));
  await startAll(page);
  const first = await front(page).textContent();
  await page.getByTestId("flash-card").click();
  await page.getByRole("button", { name: "Got it" }).click();
  await expect(front(page)).not.toHaveText(first!);
  const current = await front(page).textContent();

  await page.reload();
  await expect(front(page)).toHaveText(current!);

  const other = await context.newPage();
  await other.goto("/study");
  await expect(front(other)).toHaveText(current!);
  await other.getByTestId("flash-card").click();
  await other.getByRole("button", { name: "Got it" }).click();
  await expect(front(other)).not.toHaveText(current!);

  // The first tab still shows the old card: rating it shows the latest card instead.
  await page.getByRole("button", { name: "Tap to flip" }).click();
  await page.getByRole("button", { name: "Got it" }).click();
  await expect(page.getByRole("status").filter({ hasText: "moved on" })).toBeVisible();
});

test("starting another deck asks before replacing the session", async ({ page }) => {
  await signIn(page, uniqueEmail("cards-replace"));
  await startAll(page);
  await page.getByRole("link", { name: "Back to decks" }).click();
  await topics(page);
  await page.getByRole("button", { name: "Study Design Resilient Architectures" }).click();
  await expect(page.getByRole("heading", { name: "Replace your current session?" })).toBeFocused();
  await page.getByRole("button", { name: "Keep current session" }).click();
  await expect(page.getByText(/All SAA-C03 cards: 20 cards left/)).toBeVisible();

  await page.getByRole("button", { name: "Study Design Resilient Architectures" }).click();
  await page.getByRole("button", { name: "Start new session" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "SAA-C03 · Design Resilient Architectures" })).toBeVisible();
});

test("swipe right rates Good on a touch screen", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch only");
  await signIn(page, uniqueEmail("cards-swipe"));
  await startAll(page);
  const card = page.getByTestId("flash-card");
  const box = (await card.boundingBox())!;
  const y = box.y + 30;
  const swipe = async (from: number, to: number) => {
    await card.dispatchEvent("pointerdown", { pointerType: "touch", clientX: from, clientY: y, isPrimary: true });
    await card.dispatchEvent("pointermove", { pointerType: "touch", clientX: to, clientY: y, isPrimary: true });
    await card.dispatchEvent("pointerup", { pointerType: "touch", clientX: to, clientY: y, isPrimary: true });
  };
  const before = await front(page).textContent();
  await card.tap({ position: { x: 40, y: 30 } }); // a tap shows only the answer
  await expect(page.getByTestId("card-back")).toBeVisible();
  await expect(front(page)).toHaveCount(0);
  await card.tap({ position: { x: 40, y: 30 } }); // and back to only the question
  await expect(front(page)).toHaveText(before!);
  await expect(page.getByTestId("card-back")).toHaveCount(0);
  await card.tap({ position: { x: 40, y: 30 } });
  await swipe(box.x + 20, box.x + 20 + 150);
  await expect(front(page)).not.toHaveText(before!);
});

test("scenario cards list other ways, simplest first, on the back", async ({ page }) => {
  await signIn(page, uniqueEmail("cards-alt"));
  await page.getByText("Study one service", { exact: true }).click();
  await page.getByRole("combobox", { name: "Service" }).selectOption("SAA-C03/s/Amazon CloudWatch");
  await page.getByRole("button", { name: "Study Amazon CloudWatch" }).click();
  for (let i = 0; i < 15; i++) {
    await expect(front(page)).not.toBeEmpty();
    if ((await front(page).textContent())!.includes("configurable scripts")) break;
    const text = await front(page).textContent();
    await page.getByRole("button", { name: "Tap to flip" }).click();
    await page.getByRole("button", { name: "Got it" }).click();
    await expect(front(page)).not.toHaveText(text!);
  }
  await expect(front(page)).toContainText("configurable scripts");
  await page.getByRole("button", { name: "Tap to flip" }).click();
  const alts = page.getByTestId("card-alternatives");
  await expect(alts.getByText("Other ways, simplest first")).toBeVisible();
  await expect(alts.getByRole("listitem")).toHaveCount(2);
  await expect(alts.getByRole("listitem").first()).toContainText("Amazon Route 53 health checks");
  await expect(alts.getByRole("listitem").nth(1)).toContainText("Amazon EventBridge schedule + AWS Lambda");
  const viewport = page.viewportSize()!;
  if (viewport.width < 500) {
    const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1);
    expect(scrolls).toBe(false);
  }
});

test("topics and services are separate dropdowns; settings live on Account", async ({ page }) => {
  await signIn(page, uniqueEmail("cards-split"));
  await expect(page.getByText("Settings", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("New cards per day")).toHaveCount(0);
  await page.getByText("Study one topic", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Study Design Secure Architectures" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Service" })).toBeHidden();
  await page.getByText("Study one service", { exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Service" })).toBeVisible();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Account" }).click();
  const perDay = page.getByLabel("New cards per day");
  await expect(perDay).toHaveValue("20");
  await perDay.fill("5");
  await page.getByTestId("card-settings").getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Flash cards" }).click();
  await expect(page.getByTestId("today")).toContainText("New5");
});

test("reset progress asks first, Cancel and Esc keep progress, confirm makes every card new", async ({ page }) => {
  await signIn(page, uniqueEmail("cards-reset"));
  await startAll(page);
  await page.getByTestId("flash-card").click();
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("link", { name: "Back to decks" }).click();
  await expect(page.getByTestId("today")).toContainText("Done1");
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Account" }).click();
  const settings = page.getByTestId("card-settings");
  await expect(settings.getByRole("heading", { name: "Flash cards" })).toBeVisible();
  const open = settings.getByRole("button", { name: "Reset progress" });
  await open.click();
  const cancel = page.getByRole("button", { name: "Cancel" });
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();

  await open.click();
  await page.getByRole("group", { name: "Reset all flash card progress?" }).getByRole("button", { name: "Reset progress" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Progress reset" })).toBeVisible();
  await expect(open).toBeFocused();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Flash cards" }).click();
  await expect(page.getByTestId("today")).toContainText("Done0");
  await expect(page.getByTestId("today")).toContainText("New20");
  await expect(page.getByRole("button", { name: "Continue" })).toHaveCount(0);
});
