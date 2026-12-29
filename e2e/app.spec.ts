import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { parseProfile } from "../src/core/index.ts";

const folder = new URL("../docs/profiles/", import.meta.url);
const profiles = readdirSync(folder)
  .filter((name) => name.endsWith(".json"))
  .map((name) => parseProfile(JSON.parse(readFileSync(new URL(name, folder), "utf8"))));

// A reader who gets the catalogue's default names.
test.use({ locale: "nl-NL" });

test("shows every profile of the catalogue in full", async ({ page }) => {
  await page.goto("");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([...profiles.map((p) => p.name), "Saved data"]);

  for (const profile of profiles) {
    const section = page.getByRole("region", { name: profile.name });
    await expect(section.getByRole("heading", { level: 3 })).toHaveText(profile.requirements.map((r) => r.skill.name));
    for (const { skill, targets } of profile.requirements) {
      const article = section.getByRole("article").filter({ has: page.getByRole("heading", { name: skill.name, exact: true }) });
      for (const level of profile.levels) {
        const target = profile.scale.marks.find((m) => m.id === targets[level.id])!;
        await expect(article).toContainText(`${level.name}: ${target.name}`);
      }
      for (const behaviour of skill.behaviours) await expect(article).toContainText(behaviour.text);
    }
  }
});

test("shows the profiles before any script has run", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("");
  for (const profile of profiles) await expect(page.getByRole("region", { name: profile.name })).toBeVisible();
  // It would do nothing yet.
  await expect(page.getByLabel("Import a backup or a hand-over")).toBeDisabled();
  await context.close();
});

test("loads without errors and contacts no other server", async ({ page, baseURL }) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("request", (r) => requests.push(r.url()));

  await page.goto("", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  expect(errors).toEqual([]);
  expect(requests.filter((url) => !url.startsWith(baseURL!) && !url.startsWith("data:"))).toEqual([]);
});

test("shows a level's name for the reader's locale", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, locale: "en-GB" });
  const page = await context.newPage();
  await page.goto("");
  await expect(page.getByText(/^Mid-level: /).first()).toBeVisible();
  await expect(page.getByText("Medior")).toHaveCount(0);
  await context.close();
});
