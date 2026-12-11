import { expect, test, type Page } from "@playwright/test";
import { signIn, uniqueEmail } from "./helpers.ts";

const front = (page: Page) => page.getByTestId("card-front");

async function startAll(page: Page) {
  await page.getByRole("button", { name: "Study All SAA-C03 cards" }).click();
  await expect(page).toHaveURL(/\/study$/);
  await expect(front(page)).toBeVisible();
}

test("study with the keyboard: Space flips, 1 to 4 rate, progress moves on", async ({ page }) => {
  await signIn(page, uniqueEmail("cards-kbd"));
  await expect(page.getByTestId("today")).toContainText("New cards left today20");
  await startAll(page);
  await expect(page.getByText("0 of 20 done")).toBeVisible();

  const first = await front(page).textContent();
  await page.locator("body").press("Space");
  await expect(page.getByTestId("card-back")).toBeFocused();
  await expect(page.getByRole("button", { name: /Good/ })).toContainText("next in");
  await page.keyboard.press("3");
  await expect(front(page)).toBeFocused();
  await expect(front(page)).not.toHaveText(first!);
  await expect(page.getByTestId("card-back")).toHaveCount(0);

  await page.keyboard.press("Space");
  await page.keyboard.press("4");
  await expect(page.getByText("1 of 20 done")).toBeVisible(); // Good on a new card is a learning step; Easy finishes it

  await page.getByRole("link", { name: "Back to decks" }).click();
  await expect(page.getByTestId("today")).toContainText("Reviewed today2");
  await expect(page.getByRole("heading", { name: "Session in progress" })).toBeVisible();
});

test("the session resumes after reload and in a second tab", async ({ page, context }) => {
  await signIn(page, uniqueEmail("cards-resume"));
  await startAll(page);
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: /Easy/ }).click();
  await expect(page.getByText("1 of 20 done")).toBeVisible();
  const current = await front(page).textContent();

  await page.reload();
  await expect(front(page)).toHaveText(current!);
  await expect(page.getByText("1 of 20 done")).toBeVisible();

  const other = await context.newPage();
  await other.goto("/study");
  await expect(front(other)).toHaveText(current!);
  await other.getByRole("button", { name: "Show answer" }).click();
  await other.getByRole("button", { name: /Easy/ }).click();
  await expect(other.getByText("2 of 20 done")).toBeVisible();

  // The first tab still shows the old card: rating it shows the latest card instead.
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: /Good/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "moved on" })).toBeVisible();
  await expect(page.getByText("2 of 20 done")).toBeVisible();
});

test("starting another deck asks before replacing the session", async ({ page }) => {
  await signIn(page, uniqueEmail("cards-replace"));
  await startAll(page);
  await page.getByRole("link", { name: "Back to decks" }).click();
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
  await page.getByRole("combobox", { name: "Service" }).selectOption({ label: "Amazon VPC (5)" });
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
