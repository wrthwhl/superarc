// The speed budget. It runs in Chromium only, because the other browsers can neither slow down on demand nor report all of this.
import { gzipSync } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { writeFile, type SavedRecord } from "../src/core/index.ts";
import { sampleRecords } from "../test/helpers.ts";
import { button, comparison, mark, openFile, setUp, skills, twoReviews } from "./helpers.ts";

/**
 * Two devices. The connections are two that Lighthouse uses, slowed down the way it does in a real browser:
 * https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/models/trace/lantern/simulation/Constants.ts
 * (mobileSlow4G and desktopDense4G). The modern device runs at the full speed of the test machine.
 *
 * The limits are a little above what GitHub's machines measure. Lower them whenever the app gets faster.
 */
const devices = [
  {
    name: "slow phone",
    processor: 4,
    connection: { roundTrip: 150, down: 1.6 * 1024 },
    budget: { contentMs: 800, usableMs: 1550, skillMs: 1650, tapMs: 100, keyMs: 48 },
  },
  {
    name: "modern device",
    processor: 1,
    connection: { roundTrip: 40, down: 10 * 1024 },
    budget: { contentMs: 220, usableMs: 340, skillMs: 360, tapMs: 48, keyMs: 24 },
  },
];
type Device = (typeof devices)[number];

/**
 * How far content may jump around while the page loads: practically not at all. The rest is for words that get a few
 * pixels wider or narrower when the typefaces arrive, and for a level's name, which can change to the reader's wording
 * once the script runs. See fonts.css and localizeProfile.
 */
const layoutShiftBudget = 0.002;
/** Compressed script on first load, in kB of 1000 bytes. */
const scriptBudget = 106;

interface Measured {
  contentMs: number;
  layoutShift: number;
  responses: { key: boolean; ms: number }[];
}

declare global {
  interface Window {
    measured: Measured;
  }
}

// Every shift counts, also one that Chromium puts down to a recent tap: nobody taps while these pages load.
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    delete window.showSaveFilePicker; // its dialog cannot be driven from a test
    const measured: Measured = (window.measured = { contentMs: 0, layoutShift: 0, responses: [] });
    const observe = (options: PerformanceObserverInit & { durationThreshold?: number }, each: (entry: any) => void) =>
      new PerformanceObserver((list) => list.getEntries().forEach(each)).observe({ buffered: true, ...options });
    observe({ type: "largest-contentful-paint" }, (e) => (measured.contentMs = e.startTime));
    observe({ type: "layout-shift" }, (e) => (measured.layoutShift += e.value));
    observe({ type: "event", durationThreshold: 16 }, (e) => {
      if (e.interactionId) measured.responses.push({ key: e.name.startsWith("key"), ms: e.duration });
    });
  });
});

async function setProcessor(page: Page, device: Device) {
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setCPUThrottlingRate", { rate: device.processor });
}

/** Also switches off the cache, so that every load is as slow as the first one. */
async function setConnection(page: Page, { connection }: Device) {
  const client = await page.context().newCDPSession(page);
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  // Lighthouse's factors, which stand in for everything a connection does besides sending data.
  const bytesPerSecond = (connection.down * 0.9 * 1024) / 8;
  await client.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: connection.roundTrip * 3.75,
    downloadThroughput: bytesPerSecond,
    uploadThroughput: bytesPerSecond / 2,
  });
}

/** Opens an address and waits until the page is usable and nothing more is about to move. */
async function load(page: Page, address: string): Promise<Measured & { usableMs: number }> {
  await page.goto(address, { waitUntil: "commit" });
  // On the first page, a file can be opened as soon as the saved data has been read. That is the last thing to work.
  const usable = await page.waitForFunction(
    (first) => document.querySelector(first ? "input[type=file]:enabled" : ".mark-control :is(input, button):enabled") && performance.now(),
    address === "",
  );
  const usableMs = Number(await usable.jsonValue());
  await page.waitForTimeout(500);
  const measured = await page.evaluate(() => window.measured);
  // A skill appears as a whole, in its first paint. The largest text would count again once its typeface has loaded.
  if (address !== "") measured.contentMs = await page.evaluate(() => performance.getEntriesByName("first-contentful-paint")[0]!.startTime);
  return { ...measured, usableMs };
}

function median(values: number[]): number {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!;
}

/** Fills the list on the first page. */
async function importRecords(page: Page, records: SavedRecord[], rows: number) {
  await page.goto("");
  await openFile(page, "Open a file", writeFile("backup", records, new Date()));
  await expect(page.locator(".reviews > li")).toHaveCount(rows);
}

/** Sets up a review and opens the first skill. Returns its address. */
async function openSkill(page: Page): Promise<string> {
  await setUp(page);
  await button(page, "Start marking").click();
  await expect(mark(page, "Unaware")).toBeVisible();
  await page.waitForTimeout(600); // until it is saved
  return new URL(page.url()).hash;
}

function report(name: string, value: string) {
  test.info().annotations.push({ type: name, description: value });
  console.log(`${name}: ${value}`);
}

test("the script on first load stays small", async ({ page }) => {
  const files: Promise<Buffer>[] = [];
  page.on("response", (r) => r.request().resourceType() === "script" && files.push(r.body()));
  await page.goto("", { waitUntil: "networkidle" });
  const inPage = await page.locator("script:not([src])").allTextContents();

  // Compressed here, so that the result does not depend on the test server.
  const scripts = [...(await Promise.all(files)), ...inPage];
  const kb = scripts.reduce((sum, script) => sum + gzipSync(script).length, 0) / 1000;
  report("Compressed script", `${kb.toFixed(1)} of ${scriptBudget} kB`);
  expect(kb).toBeGreaterThan(0);
  expect(kb).toBeLessThanOrEqual(scriptBudget);
});

for (const device of devices) {
  const { budget } = device;

  for (const visit of ["nothing saved", "saved data", "a skill", "a comparison"]) {
    test(`${device.name}, ${visit}: the page appears in time and stays in place`, async ({ page, context }) => {
      if (visit === "saved data") await importRecords(page, sampleRecords(), 3);
      if (visit === "a comparison") await importRecords(page, twoReviews(), 5);
      // The build cannot write a skill or a comparison into the page. They show up once the script has run.
      const address = visit === "a skill" ? await openSkill(page) : visit === "a comparison" ? comparison : "";
      const [contentBudget, usableBudget] = address ? [budget.skillMs, budget.skillMs] : [budget.contentMs, budget.usableMs];
      const loads: Awaited<ReturnType<typeof load>>[] = [];
      for (let i = 0; i < 5; i++) {
        const tab = await context.newPage();
        await setProcessor(tab, device);
        await setConnection(tab, device);
        loads.push(await load(tab, address));
        await tab.close();
      }
      const content = median(loads.map((l) => l.contentMs));
      const usable = median(loads.map((l) => l.usableMs));
      const shift = Math.max(...loads.map((l) => l.layoutShift));
      report(`Content visible, ${device.name}, ${visit}`, `${Math.round(content)} of ${contentBudget} ms`);
      report(`Controls work, ${device.name}, ${visit}`, `${Math.round(usable)} of ${usableBudget} ms`);
      report(`Layout shift, ${device.name}, ${visit}`, `${shift.toFixed(3)} of ${layoutShiftBudget}`);
      expect(content).toBeGreaterThan(0);
      expect.soft(content).toBeLessThanOrEqual(contentBudget);
      expect.soft(usable).toBeLessThanOrEqual(usableBudget);
      expect.soft(shift).toBeLessThanOrEqual(layoutShiftBudget);
    });
  }

  test(`${device.name}: the page responds quickly to taps and keys`, async ({ page }) => {
    await openSkill(page);
    await setProcessor(page, device);

    const title = page.getByRole("heading", { level: 1 });
    const [first, second] = ["Code review", "Small, well-described changes"];
    const taps: number[] = [];
    const keys: number[] = [];
    for (let i = 0; i < 5; i++) {
      await page.locator('[data-at="mark-2"] .mark-point').tap();
      await expect(mark(page, "Aware")).toBeChecked();
      await page.waitForTimeout(100);
      await mark(page, "Aware").press("ArrowUp");
      await expect(mark(page, "Deliberate")).toBeChecked();
      await page.waitForTimeout(100);
      await button(page, /^Pin: /).first().tap();
      await button(page, "Strength").tap();
      await page.getByLabel(/^What did you see/).tap();
      await page.keyboard.type("Often");
      await button(page, /^Strength, change/).tap();
      await button(page, "Remove").tap();
      await page.getByLabel("Your note").tap();
      await page.keyboard.type("A few words ");
      await button(page, "Next skill").tap();
      await expect(title).toHaveText(second);
      // While the page change still moves, the browser takes two frames more for a tap.
      await page.waitForTimeout(700);
      await skills(page).first().tap();
      await expect(title).toHaveText(first);
      await page.waitForTimeout(500);
      await button(page, "Clear mark").tap();
      await page.waitForTimeout(300); // the browser reports a response only after the frame is shown
      const responses = await page.evaluate(() => window.measured.responses.splice(0));
      expect(responses.length).toBeGreaterThan(0);
      // A key press on a mark also counts as a click, with the same time.
      // The browser reports nothing faster than one frame, which is 16 ms.
      taps.push(Math.max(16, ...responses.filter((r) => !r.key).map((r) => r.ms)));
      keys.push(Math.max(16, ...responses.filter((r) => r.key).map((r) => r.ms)));
    }

    // The slowest response of the middle round, so that one hiccup of the test machine does not fail the check.
    report(`Slowest tap, ${device.name}`, `${median(taps)} of ${budget.tapMs} ms (rounds: ${taps.join(", ")})`);
    report(`Slowest key press, ${device.name}`, `${median(keys)} of ${budget.keyMs} ms (rounds: ${keys.join(", ")})`);
    expect.soft(median(taps)).toBeLessThanOrEqual(budget.tapMs);
    expect.soft(median(keys)).toBeLessThanOrEqual(budget.keyMs);
  });

  test(`${device.name}: the comparison and the focus skills respond quickly`, async ({ page }) => {
    await importRecords(page, twoReviews(), 5);
    await page.goto(comparison);
    await setProcessor(page, device);
    const taps: number[] = [];
    const keys: number[] = [];
    for (let i = 0; i < 3; i++) {
      for (const at of [2, 4, 1]) {
        await skills(page).nth(at).tap();
        await expect(skills(page).nth(at)).toHaveAttribute("aria-pressed", "true");
        await page.waitForTimeout(700);
      }
      await page.locator(".over-time summary").tap();
      await page.locator(".over-time summary").tap();
      await button(page, "Choose focus skills").tap();
      await page.waitForTimeout(700);
      await page.locator(".focus-choice").nth(1).tap();
      await page.getByLabel("First step").tap();
      await page.keyboard.type("A few words");
      await page.locator(".focus-choice").nth(1).tap();
      await button(page, "Back").tap();
      await page.waitForTimeout(700);
      const responses = await page.evaluate(() => window.measured.responses.splice(0));
      taps.push(Math.max(16, ...responses.filter((r) => !r.key).map((r) => r.ms)));
      keys.push(Math.max(16, ...responses.filter((r) => r.key).map((r) => r.ms)));
    }
    report(`Slowest tap on the comparison, ${device.name}`, `${median(taps)} of ${budget.tapMs} ms (rounds: ${taps.join(", ")})`);
    report(`Slowest key press on the focus skills, ${device.name}`, `${median(keys)} of ${budget.keyMs} ms (rounds: ${keys.join(", ")})`);
    expect.soft(median(taps)).toBeLessThanOrEqual(budget.tapMs);
    expect.soft(median(keys)).toBeLessThanOrEqual(budget.keyMs);
  });
}
