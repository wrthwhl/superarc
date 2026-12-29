import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { parseProfile } from "../src/core/index.ts";

const file = new URL("../docs/profiles/software-engineer.json", import.meta.url);
const { levels, scale } = parseProfile(JSON.parse(readFileSync(file, "utf8")));
/** What the page calls the target of the level it shows. */
const targetName = `${levels.find((l) => l.id === "mid")!.name} target`;

const stage = (page: Page) => page.getByRole("region").filter({ has: page.getByRole("radiogroup") }).last();
const mark = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(`^${name}`) });
/** The rings around the marker of the target */
const target = (page: Page) => stage(page).locator(".target");
const tip = (page: Page) => page.locator(".tip:popover-open");

/** Waits until every fade and movement has ended. */
const settle = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));

test.beforeEach(async ({ page }) => {
  await page.goto("design.html");
  await page.evaluate(() => document.fonts.ready);
});

test("marks can be chosen by keyboard, and up leads to the higher mark", async ({ page }) => {
  await mark(page, "Unaware").focus();
  await page.keyboard.press("Space");
  await expect(mark(page, "Unaware")).toBeChecked();
  await page.keyboard.press("ArrowUp");
  await expect(mark(page, "Aware")).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await expect(mark(page, "Deliberate")).toBeChecked();
  await page.keyboard.press("ArrowDown");
  await expect(mark(page, "Aware")).toBeChecked();
  await expect(mark(page, "Aware")).toBeFocused();
  await expect(stage(page)).toHaveAttribute("data-mark", "mark-2");
});

test('the "i" explains a mark, by keyboard and on hover', async ({ page }) => {
  const info = page.getByRole("button", { name: "What Deliberate means" });
  await info.focus();
  await page.keyboard.press("Enter");
  await expect(tip(page)).toContainText(scale.marks.find((m) => m.name === "Deliberate")!.meaning);
  // Nothing hints at the target before a mark is chosen.
  await expect(tip(page)).not.toContainText("target");
  await page.keyboard.press("Escape");
  await expect(tip(page)).toHaveCount(0);

  await info.hover();
  await expect(tip(page)).toBeVisible();
  // It sits next to its button, and stays open while the pointer is on it.
  const [button, box] = [(await info.boundingBox())!, (await tip(page).boundingBox())!];
  expect(Math.abs(button.x + button.width / 2 - (box.x + box.width / 2))).toBeLessThan(4);
  expect(Math.abs(box.y - (button.y + button.height))).toBeLessThan(4);
  await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 8 });
  await expect(tip(page)).toBeVisible();
  await page.mouse.move(2, 2);
  await expect(tip(page)).toHaveCount(0);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("the target appears only after a choice, around its own marker", async ({ page }) => {
  await expect(target(page)).toHaveCount(0);
  await expect(page.getByRole("radio", { name: targetName })).toHaveCount(0);

  // A click on a marker on the line chooses the mark.
  await stage(page).locator('[data-at="mark-2"] .mark-point').click();
  await expect(mark(page, "Aware")).toBeChecked();
  await expect(target(page)).toHaveCount(1);
  await expect(page.getByRole("radio", { name: targetName })).toHaveAccessibleName(/^Deliberate/);
  await settle(page);

  await target(page).click({ position: { x: 30, y: 4 } });
  await expect(tip(page)).toContainText(targetName);
  await expect(mark(page, "Aware")).toBeChecked();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Clear mark" }).click();
  await expect(target(page)).toHaveCount(0);
});

for (const width of [320, 390, 700, 1280]) {
  test(`at ${width} px the marks sit on the line, and nothing covers it`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mark(page, "Deliberate").check();
    await settle(page);

    const found = await stage(page).evaluate((element) => {
      const svg = [...element.querySelectorAll<SVGSVGElement>(".curve-line")].find((s) => s.getBoundingClientRect().width > 0)!;
      const box = svg.getBoundingClientRect();
      // The paths consist of straight pieces, so their corners say where the line is.
      const line = [...svg.querySelectorAll("path")].flatMap((path) =>
        [...path.getAttribute("d")!.matchAll(/([\d.]+) ([\d.]+)/g)].map(([, x, y]) => ({
          x: box.x + (Number(x) / 100) * box.width,
          y: box.y + (Number(y) / 100) * box.height,
        })),
      );
      const center = (e: Element) => {
        const r = e.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      };
      line.sort((a, b) => a.x - b.x);
      /** How far a point is from the line, also where it falls between two dots */
      const distance = (p: { x: number; y: number }) =>
        Math.min(
          ...line.slice(1).map((b, i) => {
            const a = line[i]!;
            const [dx, dy] = [b.x - a.x, b.y - a.y];
            const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
            return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
          }),
        );
      const boxes = [...element.querySelectorAll(".mark-card, .mark-word > *")].map((e) => e.getBoundingClientRect());
      const cards = [...element.querySelectorAll(".mark-card")];
      return {
        offLine: Math.max(...[...element.querySelectorAll(".mark-point, .mark-chosen, .target")].map((p) => distance(center(p)))),
        covered: line.filter((l) => boxes.some((b) => l.x > b.left - 4 && l.x < b.right + 4 && l.y > b.top - 4 && l.y < b.bottom + 4)).length,
        overlaps: boxes.filter((a, i) =>
          boxes.some((b, j) => i !== j && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
        ).length,
        cutOff: cards.filter((c) => {
          const [name, info] = [c.querySelector(".mark-name")!, c.parentElement!.querySelector(".mark-info svg")!];
          return name.getBoundingClientRect().right > info.getBoundingClientRect().left;
        }).length,
        points: [...element.querySelectorAll(".mark-point")].map(center),
        pageScrollsSideways: document.documentElement.scrollWidth > innerWidth,
      };
    });

    expect(found).toMatchObject({ covered: 0, overlaps: 0, cutOff: 0, pageScrollsSideways: false });
    expect(found.offLine).toBeLessThan(3);
    // From Unaware at the bottom left to Intuitive at the top right
    for (const [i, point] of found.points.slice(1).entries()) {
      expect(point.x).toBeGreaterThan(found.points[i]!.x);
      expect(point.y).toBeLessThan(found.points[i]!.y);
    }
  });
}

test("the chosen point travels along the line, and stays still with reduced motion", async ({ page }) => {
  const moving = () => page.evaluate(() => document.getAnimations().map((a) => (a as CSSTransition).transitionProperty));
  await mark(page, "Unaware").check();
  await settle(page);
  await mark(page, "Intuitive").check();
  expect(await moving()).toContain("--u");
  await settle(page);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await mark(page, "Unaware").check();
  expect(await moving()).toEqual([]);
});

test("no frame takes longer than 50 ms while the stage changes, on a slow processor", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium can slow down on demand.");
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });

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
  test.info().annotations.push({ type: "Slowest frame", description: `${middle.toFixed(0)} of 50 ms` });
  console.log(`Slowest frame: ${middle.toFixed(0)} of 50 ms (${slowest.map((s) => s.toFixed(0)).join(", ")})`);
  expect(middle).toBeLessThanOrEqual(50);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`text and symbols have enough contrast on every stage, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const weak: string[] = [];
    for (const name of [undefined, "Unaware", "Aware", "Deliberate", "Intuitive"]) {
      if (name) await mark(page, name).check();
      weak.push(
        ...(await stage(page).evaluate((element, name) => {
          const context = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
          const luminance = (color: string) => {
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
            const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((v) =>
              v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
            );
            return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
          };
          const contrast = (a: string, b: string) => {
            const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
            return (high! + 0.05) / (low! + 0.05);
          };
          const style = (e: Element) => getComputedStyle(e);
          const ground = style(element).backgroundColor;
          // Symbols and lines need 3, text needs 4.5 (WCAG 2.2, 1.4.3 and 1.4.11).
          const pairs: [string, string, string, number][] = [
            ...[...element.querySelectorAll(".label, .title, .button-quiet, .mark-word > *")].map(
              (e): [string, string, string, number] => [e.className, style(e).color, ground, 4.5],
            ),
            ...[...element.querySelectorAll(".mark-card")].flatMap((card) =>
              [...card.parentElement!.querySelectorAll(".mark-name, .mark-info")].map((e): [string, string, string, number] => [
                `${e.className} on its card`,
                style(e).color,
                style(card).backgroundColor,
                4.5,
              ]),
            ),
            ...[...element.querySelectorAll(".curve-line path")].map((e): [string, string, string, number] => ["line", style(e).stroke, ground, 3]),
            ...[...element.querySelectorAll(".mark-chosen")].map((e): [string, string, string, number] => ["chosen", style(e).backgroundColor, ground, 3]),
            ...[...element.querySelectorAll(".mark-point, .mark-chosen")].map((e): [string, string, string, number] => [
              `symbol in ${e.className}`,
              style(e).color,
              style(e).backgroundColor,
              3,
            ]),
            ...[...element.querySelectorAll(".target")].map((e): [string, string, string, number] => ["target", style(e).borderTopColor, ground, 3]),
          ];
          return pairs
            .filter(([, a, b, least]) => contrast(a, b) < least)
            .map(([what, a, b]) => `${name}: ${what} ${contrast(a, b).toFixed(2)}`);
        }, name)),
      );
    }
    expect(weak).toEqual([]);
  });
}

test("the app itself does not use the design yet, and the design loads from no other server", async ({ page, baseURL }) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("", { waitUntil: "networkidle" });
  expect(requests.filter((url) => /\.(css|woff2)$/.test(url))).toEqual([]);
  await page.goto("design.html", { waitUntil: "networkidle" });
  expect(requests.filter((url) => !url.startsWith(baseURL!) && !url.startsWith("data:"))).toEqual([]);
});
