import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { readFile } from "../src/core/index.ts";

export const mark = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(`^${name}`) });
export const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
/** The skill buttons above the marking screen */
export const skills = (page: Page) => page.locator(".skill-button");

/** Sets up a review of Robin by Alex, as a software engineer at the middle level. */
export async function setUp(page: Page) {
  await page.goto("");
  await page.getByRole("combobox", { name: "Role" }).selectOption("software-engineer");
  await page.getByLabel("Who is it about?").fill("Robin");
  await page.getByLabel("Your name, as their lead").fill("Alex");
  await page.locator("[name=level][value=mid]").check();
  await page.getByRole("button", { name: "Set up" }).click();
}

/** Marks every skill from the open one to the last, and stops before "Finish". */
export async function markRest(page: Page, names = ["Deliberate"]) {
  for (let i = 0; ; i++) {
    await mark(page, names[i % names.length]!).check();
    const next = page.getByRole("button", { name: "Next skill" });
    if ((await next.count()) === 0) return;
    const title = page.getByRole("heading", { level: 1 });
    const before = await title.textContent();
    await next.click();
    // The next skill has arrived once the title has changed.
    await page.waitForFunction((before) => document.querySelector("main h1")?.textContent !== before, before);
  }
}

export async function openFile(page: Page, label: string, content: string | Buffer) {
  await page.getByLabel(label).setInputFiles({ name: "file.json", mimeType: "application/json", buffer: Buffer.from(content) });
}

/** The file that a button saves, read again */
export async function download(page: Page, button: Locator) {
  const [file] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const text = readFileSync(await file.path(), "utf8");
  return { name: file.suggestedFilename(), text, content: readFile(text) };
}
