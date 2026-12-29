// How smoothly the mark control and the comparison move. It runs after the other tests and alone, because a busy machine drops frames too.
// In Chromium only, since the other browsers cannot slow down on demand.
import { test, expect, type Page } from "@playwright/test";
import { mark } from "./helpers.ts";

const marker = async (page: Page, id: string) => {
  const box = (await page.locator(`.mark-control:not(.compare-curve) [data-at="${id}"] .mark-point`).last().boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Waits until every fade and movement has ended. */
const settle = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));

/** The longest time between two frames, from the first frame of the movement. The one before answers the tap, which is a separate budget. */
async function slowestFrame(page: Page, change: () => Promise<unknown>): Promise<number> {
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
  await change();
  const slowest = await measured;
  await settle(page);
  return slowest;
}

/** Takes the middle of the rounds, so that one hiccup of the test machine does not count. */
function withinBudget(what: string, rounds: number[], budget: number) {
  const middle = rounds.toSorted((a, b) => a - b)[Math.floor(rounds.length / 2)]!;
  test.info().annotations.push({ type: what, description: `${middle.toFixed(0)} of ${budget} ms` });
  console.log(`${what}: ${middle.toFixed(0)} of ${budget} ms (${rounds.map((r) => r.toFixed(0)).join(", ")})`);
  expect(middle).toBeLessThanOrEqual(budget);
}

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
      slowest.push(await slowestFrame(page, () => mark(page, name).check()));
    }
    withinBudget(`Slowest frame, ${speed} processor`, slowest, budget);
  });

  test(`no frame is late while two people walk along the line, on a ${speed} processor`, async ({ page }) => {
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setCPUThrottlingRate", { rate });
    const [robin, alex] = ["Robin now", "Alex now"].map((label) => page.getByLabel(label));
    // The stage and its text get another colour too when the two meet on one mark, and when they part.
    const slowest: number[] = [];
    for (const [list, name] of [[alex, "Intuitive"], [robin, "Unaware"], [alex, "Unaware"], [alex, "Deliberate"], [robin, "Deliberate"]] as const) {
      slowest.push(await slowestFrame(page, () => list!.selectOption(name)));
    }
    withinBudget(`Slowest frame of the comparison, ${speed} processor`, slowest, budget);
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
