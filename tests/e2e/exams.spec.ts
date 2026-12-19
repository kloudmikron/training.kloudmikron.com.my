import { expect, test } from "@playwright/test";
import { answerCurrent, DOMAIN, openExams, signIn, startDrill, uniqueEmail } from "./helpers.ts";

test("mock exam: answer, flag, navigate, resume after reload, review, submit, results", async ({ page }) => {
  test.setTimeout(90_000); // 65-question walk-through; slow under full parallel load
  await signIn(page, uniqueEmail("exam-full"));
  await openExams(page);
  await expect(page.getByTestId("exam-rules")).toContainText("65 questions, 130 minutes");
  await expect(page.getByRole("main").getByText(/Not affiliated with, endorsed by or sponsored by Amazon Web Services/)).toBeVisible();
  await expect(page.getByText("Beta", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Start mock exam" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /SAA-C03 mock exam/ })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Question 1 of 65" })).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/^2:09:\d\d$|^2:10:00$/);

  await answerCurrent(page);
  await expect(page.getByTestId("saved")).toBeVisible();
  await page.getByRole("button", { name: "Flag for review" }).click();
  await expect(page.getByRole("button", { name: "Flagged", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "Question 2 of 65" })).toBeFocused();

  await page.getByText(/All questions \(1 of 65 answered\)/).click();
  await expect(page.getByRole("button", { name: "Question 1, answered, flagged" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Question 2, not answered, current" })).toHaveAttribute("aria-current", "step");
  await expect(page.getByTestId("saved")).toBeVisible();

  // Reload resumes on the first unanswered question, with the answer and flag kept.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Question 2 of 65" })).toBeVisible();
  await page.getByText(/All questions \(1 of 65 answered\)/).click();
  await page.getByRole("button", { name: "Question 1, answered, flagged" }).click();
  await expect(page.getByRole("heading", { name: "Question 1 of 65" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Flagged", exact: true })).toHaveAttribute("aria-pressed", "true");

  // The exams page lists it as in progress.
  await page.getByRole("link", { name: "Back to exams (the timer keeps running)" }).click();
  await expect(page.getByText("SAA-C03 mock exam: 1 of 65 answered")).toBeVisible();
  await page.getByRole("link", { name: "Continue SAA-C03 mock exam" }).click();
  await expect(page.getByRole("heading", { name: "Question 2 of 65" })).toBeVisible();

  await page.getByText(/All questions/).click(); // Review lives in the question list, keeping the bottom bar to Previous / Next
  await page.getByRole("button", { name: "Review answers" }).click();
  await expect(page.getByRole("heading", { name: "Review your answers" })).toBeFocused();
  await expect(page.getByTestId("review-counts")).toHaveText("1 answered · 64 not answered · 1 flagged");
  await expect(page.getByTestId("review-flagged").getByRole("button")).toHaveAccessibleName("Go to question 1");
  await page.getByRole("button", { name: "Submit exam" }).click();
  await expect(page.getByRole("heading", { name: "Submit now?" })).toBeFocused();
  await expect(page.getByText("64 questions are not answered and will count as wrong.")).toBeVisible();
  await page.getByRole("button", { name: "Submit", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: /Results: SAA-C03 mock exam/ })).toBeFocused();
  await expect(page.getByTestId("score")).toContainText(/of 65 correct/);
  await expect(page.getByTestId("score")).toContainText("Estimated scaled score");
  await expect(page.getByTestId("score")).toContainText("Estimated passing mark720");
  await expect(page.getByTestId("verdict")).toHaveText("Below the estimated passing mark");
  await expect(page.getByText("This is practice feedback, not a prediction of your real exam result.")).toBeVisible();
  await expect(page.getByTestId("domain-table").getByRole("row")).toHaveCount(5);
  await expect(page.getByTestId("review-item")).toHaveCount(65);
  await expect(page.getByTestId("review-item").nth(1)).toContainText("Not answered");
  await expect(page.getByTestId("review-item").nth(1)).toContainText("Correct answer");
  await expect(page.getByTestId("review-item").nth(1).getByRole("link").first()).toHaveAttribute("href", /^https:\/\/(docs\.)?aws\.amazon\.com\//);
  await page.getByLabel("Show only questions I got wrong or skipped").check();
  expect(await page.getByTestId("review-item").count()).toBeGreaterThanOrEqual(64);

  // Results persist and appear in the history.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: /Results: SAA-C03 mock exam/ })).toBeVisible();
  await page.getByRole("link", { name: "Back to exams" }).click();
  await expect(page.getByTestId("history")).toContainText("SAA-C03 mock exam");
  await expect(page.getByRole("heading", { name: "In progress" })).toHaveCount(0);
});

test("drill: untimed, multi-answer limit, replace prompt, all answered, no pass verdict", async ({ page }) => {
  await signIn(page, uniqueEmail("exam-drill"));
  await openExams(page);
  await startDrill(page);
  await expect(page.getByText("No time limit")).toBeVisible();
  await expect(page.getByRole("timer")).toHaveCount(0);

  // A second drill asks before ending the first.
  await page.getByRole("link", { name: "Back to exams (the timer keeps running)" }).click();
  await page.getByRole("button", { name: "Start drill" }).click();
  await expect(page.getByRole("heading", { name: "Start again?" })).toBeFocused();
  await page.getByRole("button", { name: "Keep it" }).click();
  await page.getByRole("link", { name: `Continue SAA-C03 drill: ${DOMAIN}` }).click();
  await expect(page.getByRole("heading", { name: "Question 1 of 10" })).toBeVisible();

  for (let i = 1; i <= 10; i++) {
    await expect(page.getByRole("heading", { name: `Question ${i} of 10` })).toBeVisible();
    await answerCurrent(page);
    // A multi question stops further choices at its limit.
    const unchecked = page.getByRole("main").getByRole("group").getByRole("checkbox", { checked: false });
    if (await unchecked.count()) await expect(unchecked.first()).toBeDisabled();
    await page.getByRole("button", { name: i < 10 ? "Next" : "Review answers" }).first().click();
  }
  await expect(page.getByTestId("review-counts")).toHaveText("10 answered · 0 not answered · 0 flagged");
  await page.getByRole("button", { name: "Submit exam" }).click();
  await expect(page.getByText(/questions are not answered/)).toHaveCount(0);
  await page.getByRole("button", { name: "Submit", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: `Results: SAA-C03 drill: ${DOMAIN}` })).toBeVisible();
  await expect(page.getByTestId("score")).toContainText(/of 10 correct/);
  await expect(page.getByTestId("verdict")).toHaveCount(0);
  await expect(page.getByTestId("review-item")).toHaveCount(10);
  await expect(page.getByTestId("review-item").first()).toContainText("Your answer");
  await expect(page.getByRole("button", { name: `Drill ${DOMAIN}` })).toBeVisible();
});

test("timed drill submits itself when the clock reaches zero", async ({ page }) => {
  await page.clock.install();
  await signIn(page, uniqueEmail("exam-timeout"));
  await openExams(page);
  await startDrill(page, { timed: true });
  await expect(page.getByRole("timer")).toHaveText(/^(19:5\d|20:00)$/);
  await answerCurrent(page);
  await expect(page.getByTestId("saved")).toBeVisible();

  await page.clock.fastForward("15:00");
  await expect(page.getByRole("timer")).toHaveText(/^4:/);
  await page.clock.fastForward("05:30");
  await expect(page.getByRole("heading", { level: 1, name: `Results: SAA-C03 drill: ${DOMAIN}` })).toBeVisible();
  await expect(page.getByTestId("score")).toContainText(/of 10 correct/);
});
