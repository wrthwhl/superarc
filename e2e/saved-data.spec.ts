import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { assessmentRecord, readFile, withOnly, writeFile } from "../src/core/index.ts";
import { assess, sampleRecords, softwareEngineer } from "../test/helpers.ts";

const records = sampleRecords();
const backup = writeFile("backup", records, new Date("2026-04-03T10:00:00Z"));

/** Opens the app in a browser that offers downloads only, as Firefox and Safari do. */
async function open(page: Page) {
  await page.addInitScript(() => delete window.showSaveFilePicker);
  await page.goto("");
}

async function importText(page: Page, content: string | Buffer) {
  await page
    .getByLabel("Import a backup or a hand-over")
    .setInputFiles({ name: "file.json", mimeType: "application/json", buffer: Buffer.from(content) });
}

async function download(page: Page, button: string) {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()]);
  return { name: file.suggestedFilename(), content: readFile(readFileSync(await file.path(), "utf8")) };
}

test("saved data survives a reload, and a backup restores all of it in an empty browser", async ({ page, browser, baseURL }) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));

  await open(page);
  await expect(page.getByText("Nothing is saved yet.")).toBeVisible();
  await importText(page, backup);
  await expect(page.getByRole("status")).toHaveText("Backup read: 3 records added.");

  await page.reload();
  await expect(page.getByRole("group")).toHaveCount(3);
  await expect(page.getByText("There is no backup yet.")).toBeVisible();
  const exported = await download(page, "Export a backup");
  expect(exported.name).toMatch(/^superarc-backup-\d{4}-\d\d-\d\d\.json$/);
  expect(exported.content.records).toEqual(records);
  await page.reload();
  await expect(page.getByText("Last backup: ")).toBeVisible();

  // A new context is a browser with nothing saved.
  const empty = await browser.newContext({ baseURL });
  const other = await empty.newPage();
  await open(other);
  await expect(other.getByText("Nothing is saved yet.")).toBeVisible();
  await importText(other, JSON.stringify(exported.content));
  await expect(other.getByRole("status")).toHaveText("Backup read: 3 records added.");
  await other.reload();
  expect((await download(other, "Export a backup")).content.records).toEqual(records);
  await empty.close();

  expect(requests.filter((url) => !url.startsWith(baseURL!) && !url.startsWith("data:") && !url.startsWith("blob:"))).toEqual([]);
});

test("a hand-over holds only what was ticked", async ({ page }) => {
  await open(page);
  await importText(page, backup);
  await expect(page.getByRole("button", { name: "Export a hand-over" })).toBeDisabled();

  const own = page.getByRole("group", { name: "Own assessment of robin" });
  await own.getByLabel("Share all marks").check();
  await own.getByLabel("Note: Ein ruhiges Quartal").check();

  const { name, content } = await download(page, "Export a hand-over");
  expect(name).toMatch(/^superarc-hand-over-/);
  expect(content.kind).toBe("hand-over");
  expect(content.records).toEqual([withOnly(records[0]!, new Set(), new Set([1]))]);
  // Sharing something is not a backup.
  await expect(page.getByText("There is no backup yet.")).toBeVisible();
});

test("a received assessment stays hidden until the other side has marked the same skills", async ({ page }) => {
  await open(page);
  const [self, lead] = records;
  await importText(page, writeFile("hand-over", [self!], new Date()));

  const received = page.getByRole("group", { name: "Own assessment of robin" });
  const expectHidden = async () => {
    await expect(received).toContainText("hidden");
    await expect(received).toContainText("Code review, Small, well-described changes");
    // Not even in the page's source. Testing appears only in a note.
    expect(await received.innerHTML()).not.toMatch(/Unaware|Aware|Deliberate|Intuitive|mark-\d|strength|focus|Testing|Kim|Quartal/);
    await expect(received.getByRole("checkbox")).toHaveCount(0);
  };
  await expectHidden();
  await page.reload();
  await expectHidden();

  // The lead has marked one of the two skills, then both.
  await importText(page, writeFile("backup", [lead!], new Date()));
  await expect(page.getByRole("group")).toHaveCount(2);
  await expectHidden();
  const complete = assess("lead", { "code-review": "mark-2", "small-changes": "mark-3" });
  await importText(page, writeFile("backup", [assessmentRecord(crypto.randomUUID(), complete, softwareEngineer)], new Date()));
  await expect(received).toContainText("Code review: Deliberate");
  await expect(received).toContainText("Paired with Kim");
});

test("a damaged file is refused and changes nothing", async ({ page }) => {
  await open(page);
  await importText(page, backup);
  await expect(page.getByRole("group")).toHaveCount(3);

  const damagedByte = Buffer.from(backup);
  damagedByte[damagedByte.indexOf("🌱")] = 0xff;
  const files: [string | Buffer, string][] = [
    [backup.slice(0, 500), "The file is damaged, incomplete or not from Superarc."],
    [damagedByte, "The file is damaged or not from Superarc."],
  ];
  for (const [damaged, problem] of files) {
    await importText(page, damaged);
    await expect(page.getByRole("alert")).toContainText("Your saved data was not changed.");
    await expect(page.getByRole("alert")).toContainText(problem);
  }
  await page.reload();
  expect((await download(page, "Export a backup")).content.records).toEqual(records);
});

test("deleting asks first, and then lasts", async ({ page }) => {
  await open(page);
  await importText(page, backup);
  const button = page.getByRole("button", { name: "Delete Focus skills of robin" });

  page.once("dialog", (dialog) => dialog.dismiss());
  await button.click();
  await expect(page.getByRole("group")).toHaveCount(3);
  page.once("dialog", (dialog) => dialog.accept());
  await button.click();
  await expect(page.getByRole("status")).toContainText("Deleted");
  await page.reload();
  await expect(page.getByRole("group")).toHaveCount(2);
});

test("where the browser can write files directly, a cancelled backup does not count as one", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome and Edge have this file dialog. The other tests cover downloads.");
  // The system's file dialog cannot be driven from a test. The file written here is a real one.
  await page.addInitScript(() => {
    let calls = 0;
    window.showSaveFilePicker = async () => {
      if (calls++ === 0) throw new DOMException("", "AbortError");
      return (await navigator.storage.getDirectory()).getFileHandle("backup.json", { create: true });
    };
  });
  await page.goto("");
  await importText(page, backup);

  const button = page.getByRole("button", { name: "Export a backup" });
  await button.click();
  await expect(page.getByRole("status")).toHaveText("Nothing was exported.");
  await expect(page.getByText("There is no backup yet.")).toBeVisible();
  await button.click();
  await expect(page.getByRole("status")).toHaveText("Backup with 3 records saved.");
  await expect(page.getByText("Last backup: ")).toBeVisible();

  const written = await page.evaluate(async () => {
    const handle = await (await navigator.storage.getDirectory()).getFileHandle("backup.json");
    return (await handle.getFile()).text();
  });
  expect(readFile(written).records).toEqual(records);
});
