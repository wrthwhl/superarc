// After both have marked: they compare their views, agree on what to work on, and both keep the result.
import { expect, test, type Page } from "@playwright/test";
import { writeFile, type AssessmentRecord, type FocusRecord } from "../src/core/index.ts";
import { button, comparison, download, openFile, problemsOn, skills, twoReviews } from "./helpers.ts";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const view = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const choice = (page: Page, name: string) => page.locator(".focus-choice").filter({ hasText: name }).getByRole("checkbox");
const plan = (page: Page, name: string) => page.locator(".plan").filter({ hasText: name });
const changes = "Small, well-described changes";
const writing = "Communicating technical work";

// The day of the last review in the examples
const now = new Date("2026-12-29T10:00:00");
test.use({ locale: "nl-NL", reducedMotion: "reduce", actionTimeout: 5_000 });

const errors: string[] = [];
test.beforeEach(async ({ page, context }) => {
  errors.length = 0;
  page.on("pageerror", (error) => errors.push(error.message));
  await context.addInitScript(() => delete window.showSaveFilePicker); // its dialog cannot be driven from a test
  await page.clock.setFixedTime(now);
});
test.afterEach(() => expect(errors).toEqual([]));

/** Opens the comparison in December, with everything from September in the same browser. */
async function openComparison(page: Page, records = twoReviews(), address = comparison) {
  await page.goto("");
  await openFile(page, "Open a file", writeFile("backup", records, now));
  await expect(page.locator(".reviews > li").first()).toBeVisible();
  await page.goto(address);
  await expect(view(page, "Alex")).toBeVisible();
}

test("the largest difference leads, and what came up before shows beside it", async ({ page }) => {
  await openComparison(page);
  await expect(title(page)).toHaveText(changes);
  await expect(skills(page).first()).toHaveAttribute("aria-pressed", "true");
  await expect(skills(page).first()).toHaveAccessibleName(/different views/);
  await expect(skills(page).last()).toHaveAccessibleName(/same view/);

  await expect(view(page, "Robin")).toContainText("IntuitiveAware in September");
  await expect(view(page, "Alex")).toContainText("AwareUnaware in September");
  await expect(view(page, "Alex")).toContainText("The export could have been five changes.");
  // Robin picked it out in September, so it came up before, whoever says it now.
  await expect(view(page, "Alex")).toContainText("also in September");
  await expect(page.locator(".before-tag")).toHaveText(["Sep", "Sep"]);
  await expect(page.locator(".relation")).toHaveText("Different views");

  // The notes of September come second.
  const before = page.getByText("The import change was hard to follow.");
  await expect(before).toBeHidden();
  await page.getByText("Over time", { exact: true }).click();
  await expect(before).toBeVisible();
  await expect(page.getByText("First step you agreed on: List the parts first")).toBeVisible();

  // It stays open from skill to skill.
  await skills(page).filter({ hasText: "design" }).click();
  await expect(title(page)).toHaveText("Software design");
  await expect(page.locator(".relation")).toHaveText("Same view");
  await expect(page.locator(".over-time")).toHaveAttribute("open");
  // One behaviour differs from the skill, although the two chose the same mark.
  await expect(skills(page).filter({ hasText: "design" })).toHaveAccessibleName(/differs/);
  await expect(view(page, "Robin").locator(".picked")).toContainText("Aware");
});

test("both first marks stay, and nothing on the comparison can change them", async ({ page }) => {
  await openComparison(page);
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /agree/i })).toHaveCount(0);
  await page.goto(comparison.replace("compare", "mark/testing"));
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(view(page, "Alex")).toBeVisible();
});

test("a first review has no history to show", async ({ page }) => {
  await openComparison(page, twoReviews().slice(3));
  await expect(page.locator(".before-tag, .over-time, .voice-before")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("September");
});

test("nothing of a comparison shows by its address while one view is still closed", async ({ page }) => {
  const [, , , self] = twoReviews() as AssessmentRecord[];
  await page.goto("");
  await openFile(page, "Open a file", writeFile("backup", [{ ...self!, received: true }], now));
  await expect(page.locator(".reviews > li")).toHaveCount(1);
  for (const address of [comparison, comparison.replace("compare", "focus")]) {
    await page.goto(address);
    await expect(title(page)).toHaveText("Closed");
    await expect(page.locator("main")).not.toContainText("Most changes are small now.");
  }
});

test("the two choose what to work on, and the person gets the result", async ({ page, browser, baseURL }) => {
  // As it is with two browsers: Alex has Robin's hand-over.
  const records = twoReviews().map((r) => (r.type === "assessment" && r.assessment.by === "self" ? { ...r, received: true as const } : r));
  await openComparison(page, records);
  await button(page, "Choose focus skills").click();
  await expect(title(page)).toHaveText("What to work on next");
  await expect(button(page, "Save")).toBeDisabled();

  await choice(page, writing).check();
  await choice(page, changes).check();
  await expect(page.getByText("skills to work on until the next review.")).toBeVisible();
  // What someone picked out as a focus is already ticked.
  await expect(plan(page, writing).getByRole("checkbox", { checked: true })).toHaveCount(1);

  // A skill without a first step is not enough. The page says so at the field.
  await button(page, "Save").click();
  const step = plan(page, writing).getByLabel("First step");
  await expect(step).toBeFocused();
  await expect(page.getByRole("alert")).toHaveText(`Write a first step for ${writing}. A few words are enough.`);
  await step.fill("Put the conclusion in the first line of the next update.");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await plan(page, changes).getByLabel("First step").fill("Split the next export.");
  await plan(page, changes).getByRole("checkbox", { checked: true }).uncheck();
  await button(page, "Save").click();
  await expect(page.getByRole("alert")).toHaveText(`Choose at least one behaviour for ${changes}.`);
  await plan(page, changes).getByRole("checkbox").first().check();
  await page.getByLabel("Not enough time today?").fill("2027-01-12");

  // A look back at the comparison, or a reload, loses nothing.
  await button(page, "Back").click();
  await expect(view(page, "Alex")).toBeVisible();
  await button(page, "Choose focus skills").click();
  await page.reload();
  await expect(plan(page, changes).getByLabel("First step")).toHaveValue("Split the next export.");

  await button(page, "Save").click();
  await expect(title(page)).toHaveText("Saved");
  await expect(page.getByText("You talk again on 12 January 2027")).toBeVisible();
  const { name, content } = await download(page, button(page, "Save the file for Robin"));
  expect(name).toBe("superarc-result-2026-12-29.json");
  expect(content.records.map((r) => r.type)).toEqual(["assessment", "assessment", "focus"]);
  const { focus } = content.records[2] as FocusRecord;
  expect(focus).toMatchObject({
    person: "Robin",
    followUp: "2027-01-12",
    assessments: { self: records[3]!.id, lead: records[4]!.id },
    skills: [
      { skillId: "communicating-technical-work", behaviours: [{ behaviourId: "conclusion-first" }] },
      { skillId: "small-changes", firstStep: "Split the next export." },
    ],
  });

  // It is in the list, and changing it keeps one result and not two.
  await page.getByRole("link", { name: "Superarc, all reviews" }).click();
  await page.locator(".reviews > li").filter({ hasText: "12 January" }).getByRole("link").click();
  await expect(title(page)).toHaveText("Saved");
  await button(page, "Change").click();
  await page.getByLabel("Not enough time today?").fill("");
  await button(page, "Save").click();
  await expect(page.getByText("Look at these again in the next review.")).toBeVisible();
  const { text, content: changed } = await download(page, button(page, "Save the file for Robin"));
  expect(changed.records[2]!.id).toBe(content.records[2]!.id);

  // The saved page is in the history once, although it was opened twice.
  await page.goBack();
  await expect(page.locator(".reviews")).toBeVisible();

  // Robin opens the file. Their own assessment is there already, with a note they did not hand over.
  const robins = await browser.newContext({ baseURL, locale: "nl-NL", reducedMotion: "reduce" });
  const robin = await robins.newPage();
  const { received: _, ...own } = records[3] as AssessmentRecord;
  const kept = { ...own, assessment: { ...own.assessment, notes: [...own.assessment.notes, { skillId: "testing", text: "Only for me" }] } };
  await robin.goto("");
  await openFile(robin, "Open a file", writeFile("backup", [kept], now));
  await expect(robin.locator(".reviews > li")).toHaveCount(1);
  await openFile(robin, "Open a file", text);
  await expect(robin.getByRole("status").first()).toContainText("2 added");
  await robin.goto(comparison);
  await expect(view(robin, "Alex")).toContainText("The export arrived as one change");
  await skills(robin).filter({ hasText: "Testing" }).click();
  await expect(view(robin, "Robin")).toContainText("Only for me");
  await button(robin, "See the focus skills").click();
  await expect(robin.getByText("Put the conclusion in the first line")).toBeVisible();
  await robins.close();
});

test("the way back from the focus skills leads to the skill the two were looking at", async ({ page }) => {
  await openComparison(page);
  await skills(page).filter({ hasText: "Testing" }).click();
  await button(page, "Choose focus skills").click();
  await button(page, "Back").click();
  await expect(title(page)).toHaveText("Testing");
});

test("a damaged draft of the focus skills, or one with a behaviour that is gone, does no harm", async ({ page }) => {
  await openComparison(page);
  const open = async (draft: string) => {
    await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [`superarc:focus:${twoReviews()[3]!.id}`, draft]);
    await page.goto(comparison);
    await page.goto(comparison.replace("compare", "focus"));
    await expect(title(page)).toHaveText("What to work on next");
  };
  for (const draft of ["{}", "7", "null", `{"skillIds":["testing"],"plans":{"testing":{}},"followUp":""}`, "{"]) {
    await open(draft);
    await expect(page.locator(".plan")).toHaveCount(0);
  }
  await open(JSON.stringify({ skillIds: ["testing"], plans: { testing: { behaviourIds: ["gone"], firstStep: "Try it" } }, followUp: "" }));
  await button(page, "Save").click();
  await expect(page.getByRole("alert")).toContainText("Choose at least one behaviour");
  await expect(plan(page, "Testing").getByLabel("First step")).toHaveValue("Try it");
});

test("three focus skills are the most", async ({ page }) => {
  await openComparison(page, undefined, comparison);
  await button(page, "Choose focus skills").click();
  const boxes = page.locator(".focus-choice").getByRole("checkbox");
  for (const i of [0, 1, 2]) await boxes.nth(i).check();
  await expect(boxes.nth(3)).toBeDisabled();
  await expect(page.getByText("Three is the most.")).toBeVisible();
  await boxes.nth(0).uncheck();
  await expect(boxes.nth(3)).toBeEnabled();
});

test("the comparison and the focus skills work with the keyboard alone", async ({ page, browserName }) => {
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await openComparison(page);
  await skills(page).nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(title(page)).not.toHaveText(changes);
  await expect(skills(page).nth(1)).toBeFocused();
  // The names on the line explain themselves.
  await page.locator(".mark-label").first().focus();
  await expect(page.locator("[data-near] > .tip")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-near] > .tip")).toHaveCount(0);

  await button(page, "Choose focus skills").focus();
  await page.keyboard.press("Enter");
  await expect(title(page)).toBeFocused();
  for (let i = 0; i < 5; i++) await page.keyboard.press(tab);
  await expect(choice(page, writing)).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press(tab);
  await expect(plan(page, writing).getByLabel("First step")).toBeFocused();
  await page.keyboard.type("Say it first.");
  await button(page, "Save").focus();
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Saved");
  await expect(title(page)).toBeFocused();
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [320, 1280]) {
    test(`the comparison and the focus skills fit ${width} px and have enough contrast, ${colorScheme}`, async ({ page }) => {
      test.slow();
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 800 });
      const problems: string[] = [];
      const check = async (screen: string) => problems.push(...(await problemsOn(page)).map((p) => `${screen}: ${p}`));
      // Long names, as some people have them
      const renamed = JSON.stringify(twoReviews()).replaceAll('"Robin"', '"Maximiliana-Alexandra"').replaceAll('"Alex"', '"Bartholomew Featherstonehaugh"');
      await page.goto("");
      await openFile(page, "Open a file", writeFile("backup", JSON.parse(renamed), now));
      await expect(page.locator(".reviews > li").first()).toBeVisible();
      await page.goto(comparison);
      await page.getByText("Over time", { exact: true }).click();
      for (const button of await skills(page).all()) {
        await button.click();
        await expect(button).toHaveAttribute("aria-pressed", "true");
        await check((await title(page).textContent())!);
      }
      await button(page, "Choose focus skills").click();
      await check("focus, empty");
      await choice(page, changes).check();
      await choice(page, writing).check();
      await button(page, "Save").click();
      await expect(page.getByRole("alert")).toBeVisible();
      await check("focus, something missing");
      for (const step of await page.getByLabel("First step").all()) await step.fill("Something small");
      await page.getByLabel("Not enough time today?").fill("2027-01-12");
      await button(page, "Save").click();
      await expect(title(page)).toHaveText("Saved");
      await check("saved");
      await page.getByRole("link", { name: "Superarc, all reviews" }).click();
      await expect(page.locator(".reviews > li").first()).toBeVisible();
      await check("home");
      expect(problems).toEqual([]);
    });
  }
}
