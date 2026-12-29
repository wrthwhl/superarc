import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { parseProfile } from "../src/core/index.ts";

const folder = new URL("../docs/profiles/", import.meta.url);
const profiles = readdirSync(folder)
  .filter((name) => name.endsWith(".json"))
  .map((name) => parseProfile(JSON.parse(readFileSync(new URL(name, folder), "utf8"))));

// A reader who gets the catalogue's default names.
test.use({ locale: "nl-NL" });

test("a person's page lists what every role and level needs, with the targets", async ({ page }) => {
  await page.goto("#for=Robin&by=Alex&role=software-engineer&level=junior");
  const needs = page.locator(".needs");
  await expect(needs).toBeVisible();
  for (const profile of profiles) {
    await page.getByRole("combobox", { name: "Role" }).selectOption(profile.id);
    for (const level of profile.levels) {
      await page.getByRole("radio", { name: level.name }).check();
      await expect(needs.getByRole("heading")).toHaveText(`What a ${level.name} needs`);
      await expect(needs.getByRole("listitem")).toHaveText(
        profile.requirements.map(({ skill, targets }) => {
          const target = profile.scale.marks.find((m) => m.id === targets[level.id])!;
          return `${skill.name}Target: ${target.name}${skill.summary}`;
        }),
      );
    }
  }
});

test("shows the first page before any script has run", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Team");
  for (const { name, meaning } of profiles[0]!.scale.marks) await expect(page.locator(".four-marks")).toContainText(`${name}${meaning}`);
  // It would do nothing yet.
  await expect(page.getByLabel("Open a file")).toBeDisabled();
  await expect(page.getByRole("combobox", { name: "Role" })).toBeDisabled();
  // Pressing Enter must not send the names anywhere.
  await page.getByLabel("Who is it about?").fill("Robin");
  await page.getByLabel("Your name, as their lead").fill("Alex");
  const address = page.url();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  expect(page.url()).toBe(address);
  await context.close();
});

test("a name typed before the script runs is kept", async ({ page }) => {
  // The script is part of the page, so hold it back by changing the page on its way.
  await page.route("**/superarc/", async (route) => {
    const response = await route.fetch();
    const html = (await response.text()).replace(/<script type="module"[^>]*>/, '<script type="module">await new Promise((go) => (window.start = go));');
    await route.fulfill({ response, body: html });
  });
  await page.goto("");
  await page.getByLabel("Who is it about?").fill("Robin");
  await page.getByLabel("Your name, as their lead").fill("Alex");
  await page.evaluate(() => (window as unknown as { start: () => void }).start());
  await page.getByRole("radio", { name: "Senior" }).check();
  await expect(page.getByLabel("Who is it about?")).toHaveValue("Robin");
  await expect(page.getByLabel("Your name, as their lead")).toHaveValue("Alex");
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
  await expect(page.getByRole("radio", { name: "Mid-level" })).toBeVisible();
  await expect(page.getByText("Medior")).toHaveCount(0);
  await context.close();
});
