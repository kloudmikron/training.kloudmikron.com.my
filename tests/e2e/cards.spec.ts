import { expect, test, type Page } from "@playwright/test";
import { signIn, uniqueEmail } from "./helpers.ts";

const front = (page: Page) => page.getByTestId("card-front");

async function startAll(page: Page) {
  await page.getByRole("button", { name: /^Start studying.*All SAA-C03 cards/ }).click();
  await expect(page).toHaveURL(/\/study$/);
  await expect(front(page)).toBeVisible();
}

const topics = (page: Page) => page.getByText("Study one topic").click();

test("three choices only: Not yet, Got it, Skip; keys 1 to 3, Space flips", async ({ page }) => {
  await signIn(page, uniqueEmail("cards-kbd"));
  await expect(page.getByTestId("today")).toContainText("New cards left today20");
  await startAll(page);
  await expect(page.getByText("0 of 20 done")).toBeVisible();

  const first = await front(page).textContent();
  await page.locator("body").press("Space");
  await expect(page.getByTestId("card-back")).toBeFocused();
  const choices = page.getByRole("group", { name: "Did you know it?" }).getByRole("button");
  await expect(choices).toHaveText(["Not yet", "Got it", "Skip, I know this"]);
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
  await page.keyboard.press("3");
  await expect(page.getByText("1 of 20 done")).toBeVisible(); // a skipped card leaves the session

  await page.getByRole("link", { name: "Back to decks" }).click();
  await expect(page.getByTestId("today")).toContainText("Reviewed today2");
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
});

test("the session resumes after reload and in a second tab", async ({ page, context }) => {
  await signIn(page, uniqueEmail("cards-resume"));
  await startAll(page);
  await page.getByRole("button", { name: "Skip, I know this" }).click();
  await expect(page.getByText("1 of 20 done")).toBeVisible();
  const current = await front(page).textContent();

  await page.reload();
  await expect(front(page)).toHaveText(current!);
  await expect(page.getByText("1 of 20 done")).toBeVisible();

  const other = await context.newPage();
  await other.goto("/study");
  await expect(front(other)).toHaveText(current!);
  await other.getByRole("button", { name: "Skip, I know this" }).click();
  await expect(other.getByText("2 of 20 done")).toBeVisible();

  // The first tab still shows the old card: rating it shows the latest card instead.
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Got it" }).click();
  await expect(page.getByRole("status").filter({ hasText: "moved on" })).toBeVisible();
  await expect(page.getByText("2 of 20 done")).toBeVisible();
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

test("'I know this' skips a card, and it can be brought back", async ({ page }) => {
  await signIn(page, uniqueEmail("cards-skip"));
  await startAll(page);
  const skipped = await front(page).textContent();
  await page.getByRole("button", { name: "I know this" }).click();
  await expect(front(page)).not.toHaveText(skipped!);
  await page.getByRole("link", { name: "Back to decks" }).click();
  await page.getByRole("button", { name: "Bring back 1 skipped" }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "1 skipped cards are back" })).toBeVisible();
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
  await swipe(box.x + 40, box.x + 41); // a tap flips
  await expect(page.getByTestId("card-back")).toBeVisible();
  const before = await front(page).textContent();
  await swipe(box.x + 20, box.x + 20 + 150);
  await expect(front(page)).not.toHaveText(before!);
});

test("cloze cards hide their blanks until the answer is shown", async ({ page }) => {
  await signIn(page, uniqueEmail("cards-cloze"));
  await topics(page);
  await page.getByRole("combobox", { name: "Service" }).selectOption("SAA-C03/s/Amazon VPC");
  await page.getByRole("button", { name: "Study Amazon VPC" }).click();
  for (let i = 0; i < 10; i++) {
    await expect(front(page)).not.toBeEmpty();
    if (await front(page).getByRole("img", { name: "blank" }).count()) break;
    const text = await front(page).textContent();
    await page.getByRole("button", { name: "I know this" }).click();
    await expect(front(page)).not.toHaveText(text!);
  }
  const blanks = front(page).getByRole("img", { name: "blank" });
  await expect(blanks.first()).toBeVisible();
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(blanks).toHaveCount(0);
  await expect(front(page).locator("strong").first()).toBeVisible();
});

test("scenario cards list other ways, simplest first, on the back", async ({ page }) => {
  await signIn(page, uniqueEmail("cards-alt"));
  await topics(page);
  await page.getByRole("combobox", { name: "Service" }).selectOption("SAA-C03/s/Amazon CloudWatch");
  await page.getByRole("button", { name: "Study Amazon CloudWatch" }).click();
  for (let i = 0; i < 15; i++) {
    await expect(front(page)).not.toBeEmpty();
    if ((await front(page).textContent())!.includes("configurable scripts")) break;
    const text = await front(page).textContent();
    await page.getByRole("button", { name: "I know this" }).click();
    await expect(front(page)).not.toHaveText(text!);
  }
  await expect(front(page)).toContainText("configurable scripts");
  await page.getByRole("button", { name: "Show answer" }).click();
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
