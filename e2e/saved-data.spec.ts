import { expect, test, type Page } from "@playwright/test";
import { assessmentRecord, readFile, withOnly, writeFile } from "../src/core/index.ts";
import { assess, sampleRecords, softwareEngineer } from "../test/helpers.ts";
import { button, download, openFile } from "./helpers.ts";

const records = sampleRecords();
const backup = writeFile("backup", records, new Date("2026-04-03T10:00:00Z"));

/** Opens the app in a browser that offers downloads only, as Firefox and Safari do. */
async function open(page: Page) {
  await page.addInitScript(() => delete window.showSaveFilePicker);
  await page.goto("");
}

const importText = (page: Page, content: string | Buffer) => openFile(page, "Open a file", content);
const reviews = (page: Page) => page.locator(".reviews > li");
const backUp = (page: Page) => download(page, button(page, "Save a backup"));

test("saved data survives a reload, and a backup restores all of it in an empty browser", async ({ page, browser, baseURL }) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));

  await open(page);
  await expect(page.getByLabel("Open a file")).toBeEnabled();
  await expect(button(page, "Save a backup")).toHaveCount(0);
  await importText(page, backup);
  await expect(page.getByRole("status").first()).toHaveText("Backup opened: 3 added.");

  await page.reload();
  await expect(reviews(page)).toHaveCount(3);
  await expect(page.getByText("There is no backup yet.")).toBeVisible();
  const exported = await backUp(page);
  expect(exported.name).toMatch(/^superarc-backup-\d{4}-\d\d-\d\d\.json$/);
  expect(exported.content.records).toEqual(records);
  await page.reload();
  await expect(page.getByText("Last backup: ")).toBeVisible();

  // A new context is a browser with nothing saved.
  const empty = await browser.newContext({ baseURL });
  const other = await empty.newPage();
  await open(other);
  await expect(other.getByLabel("Open a file")).toBeEnabled();
  await expect(reviews(other)).toHaveCount(0);
  await importText(other, JSON.stringify(exported.content));
  await expect(other.getByRole("status").first()).toHaveText("Backup opened: 3 added.");
  await other.reload();
  expect((await backUp(other)).content.records).toEqual(records);
  await empty.close();

  expect(requests.filter((url) => !url.startsWith(baseURL!) && !url.startsWith("data:") && !url.startsWith("blob:"))).toEqual([]);
});

test("a hand-over holds only the words that were ticked", async ({ page }) => {
  await open(page);
  const [self] = records;
  await importText(page, writeFile("backup", [self!], new Date()));
  await page.getByRole("link", { name: "robin" }).click();
  await page.getByRole("checkbox", { name: /Ein ruhiges Quartal/ }).check();

  const { name, content } = await download(page, page.getByRole("button", { name: "Save the file for" }));
  expect(name).toMatch(/^superarc-hand-over-/);
  expect(content.kind).toBe("hand-over");
  expect(content.records).toEqual([withOnly(self!, { comments: new Set(), notes: new Set([1]) })]);

  await button(page, "Tick all").click();
  const everything = await download(page, page.getByRole("button", { name: "Save the file for" }));
  expect(everything.content.records).toEqual([self]);
  // Sharing something is not a backup.
  await page.getByRole("link", { name: "Superarc, all reviews" }).click();
  await expect(page.getByText("There is no backup yet.")).toBeVisible();
});

test("a received assessment stays closed until the other side has marked the same skills", async ({ page }) => {
  await open(page);
  const [self, lead] = records;
  await importText(page, writeFile("hand-over", [self!], new Date()));
  await expect(reviews(page)).toHaveCount(1);

  const revealing = /Unaware|Aware|Deliberate|Intuitive|mark-\d|strength\b|focus|Testing|Kim|Quartal|Praised/;
  const expectClosed = async () => {
    await expect(reviews(page).filter({ hasText: "own marks" })).toContainText("Robin has finished. Your turn", { ignoreCase: true });
    expect(await page.locator(".reviews").innerHTML()).not.toMatch(revealing);
    await reviews(page).filter({ hasText: "own marks" }).getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Closed");
    await expect(page.getByRole("listitem")).toHaveText([/Code review.*Closed/, /Small, well-described changes.*Closed/]);
    // Not even in the page's source
    expect(await page.locator(".stage").innerHTML()).not.toMatch(revealing);
    await page.getByRole("link", { name: "Superarc, all reviews" }).click();
  };
  await expectClosed();
  await page.reload();
  await expectClosed();

  // The lead has marked one of the two skills, then both.
  await importText(page, writeFile("backup", [lead!], new Date()));
  await expect(button(page, "Save a backup")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Both finished");
  const complete = assess("lead", { "code-review": "mark-2", "small-changes": "mark-3" });
  await importText(page, writeFile("backup", [assessmentRecord(crypto.randomUUID(), complete, softwareEngineer)], new Date()));
  await reviews(page).filter({ hasText: "Both finished" }).last().getByRole("link").click();
  await expect(page.getByText("Praised by two authors")).toBeVisible();
  await page.locator(".skill-button").filter({ hasText: "Testing" }).click();
  await expect(page.getByText("Paired with Kim")).toBeVisible();
});

test("what an earlier version of the app saved is still there", async ({ page }) => {
  // The first version's storage and records: a flag had a kind, and nothing else.
  await page.goto("design.html");
  const [self] = records;
  if (self!.type !== "assessment") throw new Error("expected an assessment");
  const { behaviours, ...rest } = self!.assessment;
  const flags = behaviours.map(({ skillId, behaviourId, behaviour, flag }) => ({ skillId, behaviourId, behaviour, kind: flag }));
  await page.evaluate(
    (record) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("superarc", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("records", { keyPath: "id" });
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction("records", "readwrite");
          transaction.objectStore("records").put(record);
          transaction.oncomplete = () => (request.result.close(), resolve());
        };
      }),
    { ...self!, assessment: { ...rest, flags } },
  );
  await open(page);
  await expect(reviews(page)).toHaveCount(1);
  await expect(page.getByRole("alert")).toHaveText("");
  const { content } = await backUp(page);
  const expected = behaviours.map(({ skillId, behaviourId, behaviour, flag }) => ({ skillId, behaviourId, behaviour, flag }));
  expect(content.records).toEqual([{ ...self!, assessment: { ...self!.assessment, behaviours: expected } }]);
});

test("a damaged file is refused and changes nothing", async ({ page }) => {
  await open(page);
  await importText(page, backup);
  await expect(reviews(page)).toHaveCount(3);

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
  expect((await backUp(page)).content.records).toEqual(records);
});

test("deleting asks first, and then lasts", async ({ page }) => {
  await open(page);
  await importText(page, backup);
  const focus = button(page, "Delete the focus skills of robin");

  page.once("dialog", (dialog) => dialog.dismiss());
  await focus.click();
  await expect(reviews(page)).toHaveCount(3);
  page.once("dialog", (dialog) => dialog.accept());
  await focus.click();
  await expect(reviews(page)).toHaveCount(2);
  await page.reload();
  await expect(reviews(page)).toHaveCount(2);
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

  const save = button(page, "Save a backup");
  await save.click();
  await expect(page.getByText("Nothing was saved.")).toBeVisible();
  await expect(page.getByText("There is no backup yet.")).toBeVisible();
  await save.click();
  await expect(page.getByText("Backup saved.")).toBeVisible();
  await expect(page.getByText("Last backup: ")).toBeVisible();

  const written = await page.evaluate(async () => {
    const handle = await (await navigator.storage.getDirectory()).getFileHandle("backup.json");
    return (await handle.getFile()).text();
  });
  expect(readFile(written).records).toEqual(records);
});
