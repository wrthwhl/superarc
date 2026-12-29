// The speed budget. It runs in Chromium only, because the other browsers can neither slow down on demand nor report all of this.
import { gzipSync } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { writeFile } from "../src/core/index.ts";
import { sampleRecords } from "../test/helpers.ts";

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
    budget: { contentMs: 800, usableMs: 1500, tapMs: 80, keyMs: 48 },
  },
  {
    name: "modern device",
    processor: 1,
    connection: { roundTrip: 40, down: 10 * 1024 },
    budget: { contentMs: 300, usableMs: 400, tapMs: 48, keyMs: 24 },
  },
];
type Device = (typeof devices)[number];

/**
 * How far content may jump around while the page loads: practically not at all. The rest is for a level's name,
 * which can change to the reader's wording once the script runs. See localizeProfile.
 */
const layoutShiftBudget = 0.001;
/** Compressed script on first load, in kB of 1000 bytes. */
const scriptBudget = 95;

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

/** Opens the page and waits until it is usable and nothing more is about to move. */
async function load(page: Page): Promise<Measured & { usableMs: number }> {
  await page.goto("", { waitUntil: "commit" });
  const usable = await page.waitForFunction(() => document.querySelector("input[type=file]:enabled") && performance.now());
  const usableMs = Number(await usable.jsonValue());
  await page.waitForTimeout(500);
  return { ...(await page.evaluate(() => window.measured)), usableMs };
}

function median(values: number[]): number {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!;
}

async function importSamples(page: Page) {
  await page.getByLabel("Import a backup or a hand-over").setInputFiles({
    name: "file.json",
    mimeType: "application/json",
    buffer: Buffer.from(writeFile("backup", sampleRecords(), new Date())),
  });
  await expect(page.getByRole("group")).toHaveCount(3);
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

  for (const visit of ["nothing saved", "saved data"]) {
    test(`${device.name}, ${visit}: the page appears in time and stays in place`, async ({ page, context }) => {
      if (visit === "saved data") {
        await page.goto("");
        await importSamples(page);
      }
      const loads: Awaited<ReturnType<typeof load>>[] = [];
      for (let i = 0; i < 5; i++) {
        const tab = await context.newPage();
        await setProcessor(tab, device);
        await setConnection(tab, device);
        loads.push(await load(tab));
        await tab.close();
      }
      const content = median(loads.map((l) => l.contentMs));
      const usable = median(loads.map((l) => l.usableMs));
      const shift = Math.max(...loads.map((l) => l.layoutShift));
      report(`Content visible, ${device.name}, ${visit}`, `${Math.round(content)} of ${budget.contentMs} ms`);
      report(`Controls work, ${device.name}, ${visit}`, `${Math.round(usable)} of ${budget.usableMs} ms`);
      report(`Layout shift, ${device.name}, ${visit}`, `${shift.toFixed(3)} of ${layoutShiftBudget}`);
      expect(content).toBeGreaterThan(0);
      expect.soft(content).toBeLessThanOrEqual(budget.contentMs);
      expect.soft(usable).toBeLessThanOrEqual(budget.usableMs);
      expect.soft(shift).toBeLessThanOrEqual(layoutShiftBudget);
    });
  }

  test(`${device.name}: the page responds quickly to taps and keys`, async ({ page }) => {
    await page.goto("");
    await importSamples(page);
    await setProcessor(page, device);

    const own = page.getByRole("group", { name: "Own assessment of robin" });
    const share = own.getByLabel("Share all marks");
    const status = page.getByRole("status");
    const taps: number[] = [];
    const keys: number[] = [];
    for (let i = 0; i < 5; i++) {
      await share.tap();
      await expect(share).toBeChecked();
      await page.waitForTimeout(100);
      await share.press("Space");
      await expect(share).not.toBeChecked();
      await share.press("Space");
      await page.waitForTimeout(100);
      await own.getByLabel("Note: Ein ruhiges Quartal").tap();
      await page.getByRole("button", { name: "Export a hand-over" }).tap();
      await expect(status).toContainText("Hand-over");
      await page.getByRole("button", { name: "Export a backup" }).tap();
      await expect(status).toContainText("Backup");
      await share.tap();
      await page.waitForTimeout(300); // the browser reports a response only after the frame is shown
      const responses = await page.evaluate(() => window.measured.responses.splice(0));
      expect(responses.length).toBeGreaterThan(0);
      // A key press on a checkbox also counts as a click, with the same time.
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
}
