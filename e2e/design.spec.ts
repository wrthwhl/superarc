import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { parseProfile } from "../src/core/index.ts";

const file = new URL("../docs/profiles/software-engineer.json", import.meta.url);
const { levels, scale } = parseProfile(JSON.parse(readFileSync(file, "utf8")));
/** What the page calls the target of the level it shows. */
const targetName = `${levels.find((l) => l.id === "mid")!.name} target`;

const stage = (page: Page) => page.getByRole("region").filter({ has: page.getByRole("radiogroup") }).last();
const mark = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(`^${name}`) });
/** The flag at the marker of the target */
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
  // It stays while the pointer crosses the curve to it.
  const box = (await tip(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.waitForTimeout(400);
  await expect(tip(page)).toBeVisible();
  await page.mouse.move(2, 2);
  await expect(tip(page)).toHaveCount(0);

  // The name explains itself on hover too, and only a click chooses it.
  await mark(page, "Aware").hover();
  await expect(tip(page)).toContainText(scale.marks.find((m) => m.name === "Aware")!.meaning);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("the target appears only after a choice, as a flag at its own marker", async ({ page }) => {
  await expect(target(page)).toHaveCount(0);
  await expect(page.getByRole("radio", { name: targetName })).toHaveCount(0);

  // A click on a marker on the line chooses the mark.
  await stage(page).locator('[data-at="mark-2"] .mark-point').click();
  await expect(mark(page, "Aware")).toBeChecked();
  await expect(target(page)).toHaveCount(1);
  await expect(page.getByRole("radio", { name: targetName })).toHaveAccessibleName(/^Deliberate/);
  await settle(page);

  const flag = page.getByRole("button", { name: `${targetName}: Deliberate` });
  const [cloth, marker] = [(await flag.boundingBox())!, (await stage(page).locator('[data-at="mark-3"] .mark-point').boundingBox())!];
  expect(Math.abs(cloth.x + 6 - (marker.x + marker.width / 2))).toBeLessThan(2);
  expect(Math.abs(cloth.y + cloth.height - (marker.y + marker.height / 2))).toBeLessThan(2);

  await flag.focus();
  await page.keyboard.press("Enter");
  await expect(tip(page)).toContainText(targetName);
  await expect(mark(page, "Aware")).toBeChecked();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Clear mark" }).click();
  await expect(target(page)).toHaveCount(0);
});

for (const width of [320, 390, 700, 1280]) {
  test(`at ${width} px the marks sit on the line, and no name covers it`, async ({ page }) => {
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
      const boxes = [...element.querySelectorAll(".mark-name, .mark-word > *")].map((e) => e.getBoundingClientRect());
      return {
        offLine: Math.max(...[...element.querySelectorAll(".mark-point, .mark-chosen")].map((p) => distance(center(p)))),
        covered: line.filter((l) => boxes.some((b) => l.x > b.left - 4 && l.x < b.right + 4 && l.y > b.top - 4 && l.y < b.bottom + 4)).length,
        overlaps: boxes.filter((a, i) =>
          boxes.some((b, j) => i !== j && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
        ).length,
        outside: [...element.querySelectorAll(".mark-label")].filter((label) => {
          const [inner, outer] = [label.getBoundingClientRect(), element.getBoundingClientRect()];
          return inner.left < outer.left || inner.right > outer.right || inner.bottom > outer.bottom;
        }).length,
        points: [...element.querySelectorAll(".mark-point")].map(center),
        pageScrollsSideways: document.documentElement.scrollWidth > innerWidth,
      };
    });

    expect(found).toMatchObject({ covered: 0, overlaps: 0, outside: 0, pageScrollsSideways: false });
    expect(found.offLine).toBeLessThan(3);
    // From Unaware at the bottom left to Intuitive at the top right
    for (const [i, point] of found.points.slice(1).entries()) {
      expect(point.x).toBeGreaterThan(found.points[i]!.x);
      expect(point.y).toBeLessThan(found.points[i]!.y);
    }
  });
}

for (const width of [320, 390, 700, 1280]) {
  test(`at ${width} px every explanation stays on the stage and off the names`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const chosen of [undefined, ...scale.marks]) {
      if (chosen) await mark(page, chosen.name).check();
      for (const { name } of scale.marks) {
        await page.getByRole("button", { name: `What ${name} means` }).click();
        await settle(page);
        const problems = await stage(page).evaluate((element) => {
          const [tip, outer] = [element.querySelector(".tip:popover-open")!.getBoundingClientRect(), element.getBoundingClientRect()];
          const covered = [...element.querySelectorAll(".mark-name, .mark-word > *, .mark-point")].filter((e) => {
            const range = document.createRange();
            range.selectNodeContents(e);
            return [...range.getClientRects()].some(
              (r) => r.left < tip.right && tip.left < r.right && r.top < tip.bottom && tip.top < r.bottom,
            );
          });
          return [
            ...covered.map((e) => `covers ${e.className} ${e.textContent}`),
            ...(tip.left < outer.left || tip.right > outer.right || tip.top < outer.top || tip.bottom > outer.bottom
              ? ["leaves the stage"]
              : []),
          ];
        });
        expect(problems, `${name} while ${chosen?.name ?? "nothing"} is chosen`).toEqual([]);
        await page.keyboard.press("Escape");
      }
    }
  });
}

test("what is on both pages travels between them, except with reduced motion", async ({ page }) => {
  test.skip(!(await page.evaluate(() => "startViewTransition" in document)), "This browser changes pages without movement.");
  /** The parts that move during the next page change */
  const travelling = async (button: string) => {
    await page.evaluate(() => {
      const names = new Set<string>();
      Object.assign(window, { names });
      const until = performance.now() + 600;
      requestAnimationFrame(function look(now) {
        for (const { effect } of document.getAnimations()) {
          const part = (effect as KeyframeEffect).pseudoElement?.match(/^::view-transition-group\((travels-.+)\)$/)?.[1];
          if (part) names.add(part);
        }
        if (now < until) requestAnimationFrame(look);
        else names.add("done");
      });
    });
    await page.getByRole("button", { name: button }).click();
    const seen = () => page.evaluate(() => [...(window as unknown as { names: Set<string> }).names].sort());
    await expect.poll(seen).toContain("done");
    return (await seen()).filter((name) => name !== "done");
  };

  expect(await travelling("Start marking")).toEqual(["travels-code-review", "travels-main-button", "travels-person"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await travelling("Finish")).toEqual([]);
  await expect(page.getByRole("button", { name: "Start marking" })).toBeVisible();
});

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
      // Measured while open: WebKit reports old colours for a closed explanation.
      await page.getByRole("button", { name: "What Deliberate means" }).click();
      await expect(tip(page).locator(".tip-target")).toHaveCount(name ? 1 : 0);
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
            ...[...element.querySelectorAll(".label, .title, .button-quiet, .mark-word > *, .mark-name, .mark-info, .tip:popover-open, .tip:popover-open .tip-target")].map(
              (e): [string, string, string, number] => [e.className, style(e).color, ground, 4.5],
            ),
            ...[...element.querySelectorAll(".curve-line path")].map((e): [string, string, string, number] => ["line", style(e).stroke, ground, 3]),
            ...[...element.querySelectorAll(".mark-chosen")].map((e): [string, string, string, number] => ["chosen", style(e).backgroundColor, ground, 3]),
            ...[...element.querySelectorAll(".mark-point, .mark-chosen")].map((e): [string, string, string, number] => [
              `symbol in ${e.className}`,
              style(e).color,
              style(e).backgroundColor,
              3,
            ]),
            ...[...element.querySelectorAll(".target")].map((e): [string, string, string, number] => ["target", style(e).color, ground, 3]),
          ];
          return pairs
            .filter(([, a, b, least]) => contrast(a, b) < least)
            .map(([what, a, b]) => `${name}: ${what} ${contrast(a, b).toFixed(2)}`);
        }, name)),
      );
      await page.keyboard.press("Escape");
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
