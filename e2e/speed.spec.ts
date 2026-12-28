// The speed budget. It runs in Chromium only, because the other browsers can neither slow down on demand nor report all of this.
import { gzipSync } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { writeFile } from "../src/core/index.ts";
import { sampleRecords } from "../test/helpers.ts";

const budget = {
  /** Until the main content is visible. The HTML file already holds it, so this does not wait for the script. */
  contentMs: 1500,
  /** Until the script has started, saved data is read and the controls work. */
  usableMs: 2500,
  /** From a tap or key press to the next frame on the screen. */
  responseMs: 100,
  /** How far content jumps around while the page loads. */
  layoutShift: 0.02,
  /** Compressed script on first load, in kB of 1000 bytes. */
  scriptKb: 150,
};

/**
 * A mid-range phone on a slow connection, with the numbers Lighthouse uses when it slows down a real browser:
 * https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/models/trace/lantern/simulation/Constants.ts (mobileSlow4G).
 */
const slowPhone = { cpu: 4, latency: 150 * 3.75, down: 1.6 * 1024 * 0.9, up: 750 * 0.9 };

interface Measured {
  contentMs: number;
  layoutShift: number;
  responses: number[];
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
      if (e.interactionId) measured.responses.push(e.duration);
    });
  });
});

async function slowProcessor(page: Page) {
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setCPUThrottlingRate", { rate: slowPhone.cpu });
}

/** Also switches off the cache, so that every load is as slow as the first one. */
async function slowConnection(page: Page) {
  const client = await page.context().newCDPSession(page);
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  await client.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: slowPhone.latency,
    downloadThroughput: (slowPhone.down * 1024) / 8,
    uploadThroughput: (slowPhone.up * 1024) / 8,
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
  const scripts: Promise<Buffer>[] = [];
  page.on("response", (r) => r.request().resourceType() === "script" && scripts.push(r.body()));
  await page.goto("", { waitUntil: "networkidle" });

  // Compressed here, so that the result does not depend on the test server.
  const kb = (await Promise.all(scripts)).reduce((sum, body) => sum + gzipSync(body).length, 0) / 1000;
  report("Compressed script", `${kb.toFixed(1)} of ${budget.scriptKb} kB`);
  expect(kb).toBeGreaterThan(0);
  expect(kb).toBeLessThanOrEqual(budget.scriptKb);
});

for (const visit of ["first visit", "visit with saved data"]) {
  test(`${visit}: the content appears in time and stays in place`, async ({ page, context }) => {
    if (visit !== "first visit") {
      await page.goto("");
      await importSamples(page);
    }
    const loads: Awaited<ReturnType<typeof load>>[] = [];
    for (let i = 0; i < 5; i++) {
      const tab = await context.newPage();
      await slowProcessor(tab);
      await slowConnection(tab);
      loads.push(await load(tab));
      await tab.close();
    }
    const content = median(loads.map((l) => l.contentMs));
    const usable = median(loads.map((l) => l.usableMs));
    const shift = Math.max(...loads.map((l) => l.layoutShift));
    report(`Content visible, ${visit}`, `${Math.round(content)} of ${budget.contentMs} ms`);
    report(`Usable, ${visit}`, `${Math.round(usable)} of ${budget.usableMs} ms`);
    report(`Layout shift, ${visit}`, `${shift.toFixed(3)} of ${budget.layoutShift}`);
    expect(content).toBeGreaterThan(0);
    expect.soft(content).toBeLessThanOrEqual(budget.contentMs);
    expect.soft(usable).toBeLessThanOrEqual(budget.usableMs);
    expect.soft(shift).toBeLessThanOrEqual(budget.layoutShift);
  });
}

test("the page responds quickly to taps and keys", async ({ page }) => {
  await page.goto("");
  await importSamples(page);
  await slowProcessor(page);

  const own = page.getByRole("group", { name: "Own assessment of robin" });
  const share = own.getByLabel("Share all marks");
  const status = page.getByRole("status");
  const slowest: number[] = [];
  for (let i = 0; i < 5; i++) {
    await share.tap();
    await expect(share).toBeChecked();
    await share.press("Space");
    await expect(share).not.toBeChecked();
    await share.press("Space");
    await own.getByLabel("Note: Ein ruhiges Quartal").tap();
    await page.getByRole("button", { name: "Export a hand-over" }).tap();
    await expect(status).toContainText("Hand-over");
    await page.getByRole("button", { name: "Export a backup" }).tap();
    await expect(status).toContainText("Backup");
    await share.tap();
    await page.waitForTimeout(300); // the browser reports a response only after the frame is shown
    const responses = await page.evaluate(() => window.measured.responses.splice(0));
    expect(responses.length).toBeGreaterThan(0);
    slowest.push(Math.max(...responses));
  }

  // The slowest response of the middle round, so that one hiccup of the test machine does not fail the check.
  report("Slowest response", `${median(slowest)} of ${budget.responseMs} ms (rounds: ${slowest.join(", ")})`);
  expect(median(slowest)).toBeLessThanOrEqual(budget.responseMs);
});
