// How smoothly the mark control moves. It runs after the other tests and alone, because a busy machine drops frames too.
// In Chromium only, since the other browsers cannot slow down on demand.
import { test, expect, type Page } from "@playwright/test";
import { mark } from "./helpers.ts";

const marker = async (page: Page, id: string) => {
  const box = (await page.locator(`[data-at="${id}"] .mark-point`).last().boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Waits until every fade and movement has ended. */
const settle = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));

test.beforeEach(async ({ page }) => {
  await page.goto("design.html");
  await page.evaluate(() => document.fonts.ready);
});

// A frame takes 17 ms at 60 frames per second. A fast processor misses none, and one slowed down four times at most one in a row.
for (const { speed, rate, budget } of [
  { speed: "fast", rate: 1, budget: 18 },
  { speed: "slow", rate: 4, budget: 34 },
]) {
  test(`no frame is late while the stage changes, on a ${speed} processor`, async ({ page }) => {
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setCPUThrottlingRate", { rate });

    const slowest: number[] = [];
    for (const name of ["Unaware", "Intuitive", "Aware", "Deliberate", "Unaware"]) {
      // Counts from the first frame of the movement. The frame before it answers the tap, which is a separate budget.
      const measured = page.evaluate(
        () =>
          new Promise<number>((resolve) =>
            document.addEventListener(
              "transitionstart",
              () => {
                const times: number[] = [];
                requestAnimationFrame(function next(now) {
                  times.push(now);
                  if (now - times[0]! < 450) requestAnimationFrame(next);
                  else resolve(Math.max(...times.slice(1).map((t, i) => t - times[i]!)));
                });
              },
              { once: true },
            ),
          ),
      );
      await mark(page, name).check();
      slowest.push(await measured);
      await settle(page);
    }
    // The middle of five, so that one hiccup of the test machine does not count.
    const middle = slowest.toSorted((a, b) => a - b)[2]!;
    test.info().annotations.push({ type: "Slowest frame", description: `${middle.toFixed(0)} of ${budget} ms` });
    console.log(`Slowest frame, ${speed} processor: ${middle.toFixed(0)} of ${budget} ms (${slowest.map((s) => s.toFixed(0)).join(", ")})`);
    expect(middle).toBeLessThanOrEqual(budget);
  });

  test(`no frame is late while the line follows the pointer, on a ${speed} processor`, async ({ page }) => {
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setCPUThrottlingRate", { rate });
    const [from, to] = [await marker(page, "mark-1"), await marker(page, "mark-4")];
    await page.mouse.move(from.x, from.y);
    const measured = page.evaluate(
      () =>
        new Promise<number[]>((resolve) => {
          const times: number[] = [];
          requestAnimationFrame(function next(now) {
            times.push(now);
            if (now - times[0]! < 1500) requestAnimationFrame(next);
            else resolve(times.slice(1).map((t, i) => t - times[i]!).sort((a, b) => b - a));
          });
        }),
    );
    for (let i = 1; i <= 40; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 40, from.y + ((to.y - from.y) * i) / 40);
    // The third slowest, so that one hiccup of the test machine does not count.
    const slow = (await measured)[2]!;
    console.log(`Slow frame along the line, ${speed} processor: ${slow.toFixed(0)} of ${budget} ms`);
    expect(slow).toBeLessThanOrEqual(budget);
  });
}
