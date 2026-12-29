// A review from beginning to end, in the browser: one person marks, the other marks, and only then do both open.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { behavioursAt, parseProfile } from "../src/core/index.ts";
import { button, download, mark, markRest, openFile, setUp, skills } from "./helpers.ts";

const file = new URL("../docs/profiles/software-engineer.json", import.meta.url);
const profile = parseProfile(JSON.parse(readFileSync(file, "utf8")));
const first = profile.requirements[0]!.skill;
const second = profile.requirements[1]!.skill;
const last = profile.requirements.at(-1)!.skill;
const behaviours = behavioursAt(profile, first, "mid");
const title = (page: Page) => page.getByRole("heading", { level: 1 });

test.use({ locale: "nl-NL", reducedMotion: "reduce", actionTimeout: 5_000 });
// Firefox and Safari offer downloads only. Chrome's own file dialog cannot be driven from a test.
test.beforeEach(({ context }) => context.addInitScript(() => delete window.showSaveFilePicker));

// No page may report an error on the way.
const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("pageerror", (error) => errors.push(error.message));
});
test.afterEach(() => expect(errors).toEqual([]));

test("a person follows the lead's link, marks alone, and hands over; the lead marks alone; then both open", async ({ page, browser, baseURL }) => {
  test.slow();
  await setUp(page);
  await expect(title(page)).toHaveText("Robin");
  const link = await page.getByRole("link", { name: "Mark here as Robin" }).getAttribute("href");

  // Robin has their own browser.
  const robins = await browser.newContext({ baseURL, locale: "nl-NL", reducedMotion: "reduce" });
  await robins.addInitScript(() => delete window.showSaveFilePicker);
  const robin = await robins.newPage();
  await robin.goto(link!);
  await expect(robin.getByText("Alex set your role and level.")).toBeVisible();
  await expect(robin.getByRole("radio", { name: "Medior" })).toBeChecked();
  await button(robin, "Start marking").click();

  await mark(robin, "Aware").check();
  await button(robin, `Pin: ${behaviours[0]!.text}`).click();
  await button(robin, "Strength").click();
  await robin.getByLabel(`What did you see? ${behaviours[0]!.text}`).fill("Two authors said thanks");
  await button(robin, `Differs: ${behaviours[1]!.text}`).click();
  await button(robin, "Intuitive").click();
  await robin.getByLabel("Your note").fill("A private worry");
  await markRest(robin, ["Aware", "Intuitive", "Unaware"]);
  await button(robin, "Finish").click();
  await expect(title(robin)).toHaveText("Done");
  await expect(robin.getByRole("listitem").filter({ hasText: first.name }).first()).toContainText("1 strength1 differs");

  // Only the ticked words go along. Marks, strengths and what differs always do.
  await robin.getByRole("checkbox", { name: /Two authors/ }).check();
  const { name, text, content } = await download(robin, button(robin, "Save the file for Alex"));
  expect(name).toMatch(/^superarc-hand-over-\d{4}-\d\d-\d\d\.json$/);
  expect(content.kind).toBe("hand-over");
  expect(text).not.toContain("private worry");
  const [record] = content.records;
  expect(record).toMatchObject({
    assessment: {
      by: "self",
      person: "Robin",
      lead: "Alex",
      marks: [{ skillId: first.id, markId: "mark-2" }, ...profile.requirements.slice(1).map((r) => ({ skillId: r.skill.id }))],
      behaviours: [
        { behaviourId: behaviours[0]!.id, flag: "strength", comment: "Two authors said thanks" },
        { behaviourId: behaviours[1]!.id, markId: "mark-4" },
      ],
      notes: [],
    },
  });
  await robins.close();

  // Alex opens it before marking, and learns nothing but that Robin has finished.
  await openFile(page, "Open Robin’s file", text);
  await expect(title(page)).toHaveText("Closed");
  const revealsNothing = async () => {
    const source = await page.content();
    // The words themselves are in the page's script, so look at what is on the page.
    const shown = await page.locator("main").innerHTML();
    expect(source).not.toContain("Two authors");
    expect(shown).not.toMatch(/Strength|strength\b(?!s)|Aware|Intuitive|differs/);
  };
  await revealsNothing();
  await page.reload();
  await expect(title(page)).toHaveText("Closed");
  await revealsNothing();

  await button(page, "Start marking").click();
  await expect(page.getByText("Alex about Robin")).toBeVisible();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.locator(".skill-button[data-marked]")).toHaveCount(0);
  await markRest(page);
  expect(await page.content()).not.toContain("Two authors");

  // Opening both cannot be taken back, so it asks.
  await button(page, "Finish").click();
  const dialog = page.getByRole("dialog", { name: "Open both views?" });
  await expect(dialog).toBeVisible();
  await button(page, "Keep marking").click();
  await expect(dialog).toBeHidden();
  expect(await page.content()).not.toContain("Two authors");
  await button(page, "Finish").click();
  await button(page, "Open both").click();

  await expect(title(page)).toHaveText("Open");
  await expect(page.getByRole("listitem").filter({ hasText: first.name }).first()).toHaveText(/Robin: Aware.*Alex: Deliberate/);
  await expect(page.getByText("Two authors said thanks")).toBeVisible();
  await expect(page.getByText(`${first.name} · This one Intuitive`)).toBeVisible();
  await expect(button(page, "Back")).toHaveCount(0);
  await page.getByRole("link", { name: "Superarc, all reviews" }).click();
  await expect(page.getByText("Both finished")).toBeVisible();
});

test("a draft, its note and its place survive a reload, and marking goes on at the first open skill", async ({ page }) => {
  await setUp(page);
  await button(page, "Start marking").click();
  await mark(page, "Deliberate").check();
  await page.getByLabel("Your note").fill("Said why, twice");
  await page.waitForTimeout(600); // it is saved a moment after the last key
  await page.reload();
  await expect(title(page)).toHaveText(first.name);
  await expect(mark(page, "Deliberate")).toBeChecked();
  await expect(page.getByLabel("Your note")).toHaveValue("Said why, twice");

  await page.getByRole("link", { name: "Superarc, all reviews" }).click();
  await expect(page.getByText(`1 of ${profile.requirements.length} marked by Alex`)).toBeVisible();
  await page.getByRole("link", { name: "Robin", exact: true }).click();
  await button(page, "Go on marking").click();
  await expect(title(page)).toHaveText(second.name);
  await page.goBack();
  await expect(title(page)).toHaveText("Robin");
});

test("leaving right after typing loses nothing", async ({ page }) => {
  await setUp(page);
  await button(page, "Start marking").click();
  await page.getByLabel("Your note").fill("Just typed");
  await page.goto("design.html");
  await page.goBack();
  await expect(page.getByLabel("Your note")).toHaveValue("Just typed");
});

test("the target shows only after a mark is chosen, and leaves with it", async ({ page }) => {
  await setUp(page);
  await button(page, "Start marking").click();
  await expect(title(page)).toHaveText(first.name);
  const main = page.locator("main");
  await expect(main.locator(".target")).toHaveCount(0);
  expect(await main.innerHTML()).not.toMatch(/target/i);
  await mark(page, "Unaware").check();
  await expect(main.locator(".target")).toHaveCount(1);
  await button(page, "Clear mark").click();
  await expect(main.locator(".target")).toHaveCount(0);
  await expect(mark(page, "Unaware")).toBeFocused();
});

test("Finish comes only at the last skill, once every skill has a mark", async ({ page }) => {
  await setUp(page);
  await button(page, "Start marking").click();
  await expect(button(page, "Finish")).toHaveCount(0);
  await expect(button(page, "Next skill")).toBeVisible();
  await skills(page).last().click();
  await expect(title(page)).toHaveText(last.name);
  await expect(button(page, "Next skill")).toHaveCount(0);
  await mark(page, "Aware").check();
  await expect(page.getByText(/still open/)).toBeVisible();
  await button(page, /still open/).click();
  await expect(title(page)).toHaveText(first.name);
  await skills(page).last().click();
  await expect(button(page, "Finish")).toHaveCount(0);

  await skills(page).first().click();
  await markRest(page);
  await button(page, "Finish").click();
  await expect(title(page)).toHaveText("Done");
  // Nobody else has finished, so it can still change.
  await button(page, "Back").click();
  await expect(title(page)).toHaveText(last.name);
  await mark(page, "Intuitive").check();
  await button(page, "Finish").click();
  await expect(page.getByRole("listitem").filter({ hasText: last.name })).toContainText("Intuitive");
});

test("a behaviour can differ from its skill, and the skill's button shows it", async ({ page }) => {
  await setUp(page);
  await button(page, "Start marking").click();
  const { text } = behaviours[0]!;
  // Without a mark there is nothing to differ from.
  await expect(button(page, `Differs: ${text}`)).toHaveCount(0);
  await expect(button(page, `Pin: ${text}`)).toBeVisible();
  await mark(page, "Deliberate").check();
  await expect(skills(page).first()).not.toHaveAccessibleName(/differs/);

  await button(page, `Differs: ${text}`).click();
  const choices = page.getByRole("group", { name: "The mark for this behaviour" });
  await expect(choices.getByRole("button")).toHaveText(["Unaware", "Aware", "Intuitive"]);
  await choices.getByRole("button", { name: "Aware", exact: true }).click();
  await expect(skills(page).first()).toHaveAccessibleName(/differs/);
  await expect(mark(page, "Deliberate")).toBeChecked();

  // Once the skill gets the same mark, nothing differs any more. It comes back with the difference.
  await mark(page, "Aware").check();
  await expect(skills(page).first()).not.toHaveAccessibleName(/differs/);
  await mark(page, "Intuitive").check();
  await expect(skills(page).first()).toHaveAccessibleName(/differs/);

  await button(page, `Differs, Aware, change: ${text}`).click();
  await button(page, "Remove").click();
  await expect(skills(page).first()).not.toHaveAccessibleName(/differs/);
});

test("a skill can be marked with the keyboard alone, and the focus is never lost", async ({ page, browserName }) => {
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await setUp(page);
  await button(page, "Start marking").focus();
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText(first.name);
  await expect(title(page)).toBeFocused();
  await page.keyboard.press(tab);
  await expect(mark(page, "Unaware")).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await expect(mark(page, "Aware")).toBeChecked();
  await page.keyboard.press(tab);
  await expect(button(page, `Pin: ${behaviours[0]!.text}`)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(button(page, "Strength")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button(page, `Pin: ${behaviours[0]!.text}`)).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(button(page, `Strength, change: ${behaviours[0]!.text}`)).toBeFocused();
  await button(page, "Next skill").focus();
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText(second.name);
  await expect(title(page)).toBeFocused();
});

test("two people in one browser: whoever finishes first stays closed to the other, also with the Back button", async ({ page }) => {
  await setUp(page);
  await page.getByRole("link", { name: "Mark here as Robin" }).click();
  await button(page, "Start marking").click();
  await page.getByLabel("Your note").fill("Robin's own words");
  await markRest(page, ["Intuitive"]);
  await button(page, "Finish").click();
  await expect(title(page)).toHaveText("Done");

  await page.getByRole("link", { name: "Superarc, all reviews" }).click();
  await expect(page.getByText("Finished. Opens when Alex has too")).toBeVisible();
  await expect(page.getByRole("link", { name: "Robin", exact: true })).toHaveCount(1);
  await page.goBack();
  await expect(title(page)).toHaveText("Closed");
  await expect(page.locator("main")).not.toContainText("Robin's own words");
  await expect(page.locator("main")).not.toContainText("Intuitive");
});

test("the person can look at other roles and levels, and that changes nothing", async ({ page }) => {
  await page.goto("#for=Robin&by=Alex&role=software-engineer&level=mid");
  await page.getByRole("radio", { name: "Senior" }).check();
  await expect(page.getByRole("heading", { name: "What a Senior needs" })).toBeVisible();
  await expect(page.getByText("You are only looking.")).toBeVisible();
  await button(page, "Back to yours").click();
  await expect(page.getByRole("heading", { name: "What a Medior needs" })).toBeVisible();
  await page.getByRole("combobox", { name: "Role" }).selectOption("data-scientist");
  await button(page, "Start marking").click();
  await expect(title(page)).toHaveText(first.name);
  await expect(page.getByLabel("Superarc, all reviews")).toContainText("Robin");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`every screen fits a small phone and has enough contrast, ${colorScheme}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 640 });
    const problems: string[] = [];
    const check = async (screen: string) => problems.push(...(await problemsOn(page)).map((p) => `${screen}: ${p}`));
    await page.goto("");
    await check("home, empty");
    await setUp(page);
    await expect(title(page)).toHaveText("Robin");
    await check("start, lead");
    await page.getByRole("link", { name: "Mark here as Robin" }).click();
    await expect(page.getByText("Alex set your role")).toBeVisible();
    await check("start, person");
    await button(page, "Start marking").click();
    await check("marking, open");
    await mark(page, "Aware").check();
    await button(page, `Pin: ${behaviours[0]!.text}`).click();
    await check("marking, pin");
    await button(page, "Focus").click();
    await button(page, `Differs: ${behaviours[0]!.text}`).click();
    await check("marking, differs");
    await button(page, "Intuitive").click();
    await page.getByLabel("Your note").fill("Something");
    await check("marking, all");
    await markRest(page);
    await button(page, "Finish").click();
    await expect(title(page)).toHaveText("Done");
    await check("done");
    await page.getByRole("link", { name: "Superarc, all reviews" }).click();
    await expect(page.getByText("Opens when Alex has too")).toBeVisible();
    await check("home, reviews");
    await page.getByRole("link", { name: "Robin", exact: true }).click();
    await check("closed");
    await button(page, "Start marking").click();
    await markRest(page);
    await button(page, "Finish").click();
    await button(page, "Open both").click();
    await expect(title(page)).toHaveText("Open");
    await check("both open");
    expect(problems).toEqual([]);
  });
}

/** What sticks out sideways, and text with too little contrast (WCAG 2.2, 1.4.3). The marks on the stage have their own test. */
function problemsOn(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
    const context = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
    const pixel = (...colors: string[]) => {
      context.clearRect(0, 0, 1, 1);
      for (const color of colors) {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
      }
      return [...context.getImageData(0, 0, 1, 1).data];
    };
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const grounds = (e: Element | null): string[] => {
      // The circle or diamond of a person is drawn behind their letter.
      if (e?.matches(".person")) return [getComputedStyle(e, "::before").backgroundColor];
      const found: string[] = [];
      for (; e; e = e.parentElement) {
        const color = getComputedStyle(e).backgroundColor;
        found.unshift(color);
        if (pixel(color)[3] === 255) break;
      }
      return found;
    };
    const problems: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) problems.push(`the page is ${document.documentElement.scrollWidth} px wide`);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const element = walker.currentNode.parentElement!;
      const text = walker.currentNode.textContent!.trim();
      if (!text || element.closest("script, style, noscript, .sr-only") || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const ground = grounds(element);
      const [low, high] = [luminance(pixel(...ground, getComputedStyle(element).color)), luminance(pixel(...ground))].sort((a, b) => a - b);
      const contrast = (high! + 0.05) / (low! + 0.05);
      if (contrast < 4.5) problems.push(`"${text.slice(0, 40)}" has a contrast of ${contrast.toFixed(2)}`);
    }
    return problems;
  });
}
