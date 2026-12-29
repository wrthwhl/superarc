import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { parseProfile } from "../src/core/index.ts";

const file = new URL("../docs/profiles/software-engineer.json", import.meta.url);
const { levels, scale } = parseProfile(JSON.parse(readFileSync(file, "utf8")));
/** What the page calls the target of the level it shows. */
const targetName = `${levels.find((l) => l.id === "mid")!.name} target`;

// A reader whose language has no name of its own for a level sees the default one.
test.use({ locale: "nl-NL" });

const stage = (page: Page) => page.getByRole("region").filter({ has: page.getByRole("radiogroup") }).last();
const mark = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(`^${name}`) });
/** The flag at the marker of the target */
const target = (page: Page) => stage(page).locator(".target");
/** The explanation that is on show */
const tip = (page: Page) => stage(page).locator("[data-near] > .tip");
const targetLabel = (page: Page) => stage(page).locator("[data-near] > .target-name, .target-name[data-open]");
/** The swelling line. Its box shows how wide it is and where. */
const swell = (page: Page) => stage(page).locator(".swell");
const marker = async (page: Page, id: string) => {
  const box = (await stage(page).locator(`[data-at="${id}"] .mark-point`).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const meaning = (name: string) => scale.marks.find((m) => m.name === name)!.meaning;

/** Waits until every fade and movement has ended. */
const settle = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));

/** Without motion, in light or dark. Motion goes first: Firefox can apply the two one by one, and would then fade to dark. */
const stillIn = async (page: Page, colorScheme: "light" | "dark") => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.emulateMedia({ colorScheme });
};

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

test("the line swells near the pointer, and opens into a ring at a mark", async ({ page }) => {
  const [aware, deliberate] = [await marker(page, "mark-2"), await marker(page, "mark-3")];
  const halfway = { x: (aware.x + deliberate.x) / 2, y: (aware.y + deliberate.y) / 2 };
  const opacity = async () => Number(await swell(page).evaluate((e) => (e as SVGPathElement).style.opacity || 0));

  await page.mouse.move(halfway.x + 60, halfway.y + 90);
  await expect.poll(opacity).toBeGreaterThan(0.2);
  await expect.poll(opacity).toBeLessThan(0.8);
  await page.mouse.move(halfway.x, halfway.y);
  await expect.poll(opacity).toBeGreaterThan(0.9);
  await expect(tip(page)).toHaveCount(0);

  // Beside the marker is close enough: it catches there, says what the mark means, and a click chooses it.
  await page.mouse.move(deliberate.x + 28, deliberate.y + 22);
  await expect(tip(page)).toHaveText(meaning("Deliberate"));
  // Nothing hints at the target before a mark is chosen.
  await expect(targetLabel(page)).toHaveCount(0);
  const ring = () =>
    swell(page).evaluate(
      (path, { x, y }) => {
        const { left, top } = (path as SVGPathElement).ownerSVGElement!.getBoundingClientRect();
        // 19 pixels from the centre in all directions, between the marker and the outer edge of the ring
        return [0, 1, 2, 3, 4, 5, 6, 7].every((i) => {
          const angle = (i * Math.PI) / 4;
          const point = new DOMPoint(x - left + 19 * Math.cos(angle), y - top + 19 * Math.sin(angle));
          return (path as SVGPathElement).isPointInFill(point);
        });
      },
      deliberate,
    );
  await expect.poll(ring).toBe(true);
  await page.mouse.click(deliberate.x + 28, deliberate.y + 22);
  await expect(mark(page, "Deliberate")).toBeChecked();

  await page.mouse.move(2, 2);
  await expect(tip(page)).toHaveCount(0);
  await expect(swell(page)).toHaveAttribute("d", "");
});

test("a name explains itself on hover, and halfway between two marks a click chooses nothing", async ({ page }) => {
  await mark(page, "Aware").hover();
  await expect(tip(page)).toHaveText(meaning("Aware"));
  const [aware, deliberate] = [await marker(page, "mark-2"), await marker(page, "mark-3")];
  await page.mouse.click((aware.x + deliberate.x) / 2, (aware.y + deliberate.y) / 2);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("a finger can run along the line and let go at a mark", async ({ page }) => {
  const [aware, intuitive] = [await marker(page, "mark-2"), await marker(page, "mark-4")];
  const line = stage(page).locator(".curve-reach").filter({ visible: true });
  const touch = (type: string, { x, y }: { x: number; y: number }) =>
    line.dispatchEvent(type, { pointerType: "touch", isPrimary: true, clientX: x, clientY: y });
  await expect(line).toHaveCSS("touch-action", "none");

  await touch("pointerdown", aware);
  await touch("pointermove", { x: aware.x + 20, y: aware.y - 10 });
  await expect(tip(page)).toHaveText(meaning("Aware"));
  await touch("pointermove", intuitive);
  await expect(tip(page)).toHaveText(meaning("Intuitive"));
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await touch("pointerup", intuitive);
  await expect(mark(page, "Intuitive")).toBeChecked();
  await expect(tip(page)).toHaveText(meaning("Intuitive"));

  // Let go halfway, and nothing changes.
  await touch("pointerdown", intuitive);
  await touch("pointermove", aware);
  await touch("pointercancel", aware);
  await expect(mark(page, "Intuitive")).toBeChecked();
  await expect(tip(page)).toHaveCount(0);
});

test("the keyboard opens the ring and the explanation too, and Escape closes the explanation", async ({ page }) => {
  await page.getByRole("button", { name: "Next skill" }).focus();
  await page.keyboard.press(process.platform === "darwin" ? "Alt+Tab" : "Tab");
  await expect(mark(page, "Unaware")).toBeFocused();
  await expect(tip(page)).toHaveText(meaning("Unaware"));
  await expect(swell(page)).toHaveAttribute("d", /^M/);
  await page.keyboard.press("ArrowUp");
  await expect(tip(page)).toHaveText(meaning("Aware"));
  await page.keyboard.press("Escape");
  await expect(tip(page)).toHaveCount(0);
  await expect(mark(page, "Aware")).toBeChecked();
});

test("the target appears only after a choice, as a flag at its own marker", async ({ page }) => {
  await expect(target(page)).toHaveCount(0);
  await expect(page.getByRole("radio", { name: targetName })).toHaveCount(0);

  // A click on a marker on the line chooses the mark.
  await stage(page).locator('[data-at="mark-2"] .mark-point').click();
  await expect(mark(page, "Aware")).toBeChecked();
  await expect(target(page)).toHaveCount(1);
  await expect(page.getByRole("radio", { name: targetName })).toHaveAccessibleName(/^Deliberate/);
  await expect(targetLabel(page)).toHaveCount(0);
  await settle(page);

  const [flag, at] = [(await target(page).boundingBox())!, await marker(page, "mark-3")];
  expect(Math.abs(flag.x + 6 - at.x)).toBeLessThan(2);
  expect(Math.abs(flag.y + flag.height - at.y)).toBeLessThan(2);

  // Its label stands right above the flag.
  await page.mouse.move(flag.x + 20, flag.y + 8);
  await expect(targetLabel(page)).toHaveText(targetName);
  const label = (await targetLabel(page).boundingBox())!;
  expect(Math.abs(label.y + label.height - flag.y)).toBeLessThan(6);
  await expect(mark(page, "Aware")).toBeChecked();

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
    // Where the target is matters only at its own mark.
    const all = scale.marks.map((m) => m.name);
    const cases = [undefined, ...all].flatMap((chosen) => all.map((name) => ({ chosen, name })));
    for (const targetMark of all) {
      await page.getByRole("combobox", { name: "Target" }).selectOption(targetMark);
      for (const { chosen, name } of targetMark === "Deliberate" ? cases : cases.filter((c) => c.name === targetMark)) {
        if (chosen) await mark(page, chosen).check();
        else if (await page.getByRole("button", { name: "Clear mark" }).count()) await page.getByRole("button", { name: "Clear mark" }).click();
        await mark(page, name).hover();
        await expect(tip(page)).toHaveText(meaning(name));
        const problems = await stage(page).evaluate((element) => {
          const outer = element.getBoundingClientRect();
          const boxes = (selector: string) =>
            [...element.querySelectorAll(selector)]
              .filter((e) => e.checkVisibility({ opacityProperty: true }))
              .flatMap((e) => {
                // A name's own box ends at its letters. Its text has empty space above and below.
                if (e.matches(".mark-name")) return [{ what: `name ${e.textContent}`, box: e.getBoundingClientRect() }];
                const range = document.createRange();
                range.selectNodeContents(e);
                return [...range.getClientRects()].map((box) => ({ what: `${e.className} ${e.textContent}`, box }));
              });
          const texts = boxes("[data-near] > :is(.tip, .target-name)");
          const others = boxes(".mark-name, .mark-word > *, .mark-point");
          return texts.flatMap(({ what, box }) => [
            ...(box.left < outer.left || box.right > outer.right || box.bottom > outer.bottom ? [`${what} leaves the stage`] : []),
            ...[...others, ...texts]
              .filter((o) => o.what !== what)
              .filter(({ box: b }) => b.left < box.right && box.left < b.right && b.top < box.bottom && box.top < b.bottom)
              .map((o) => `${what} covers ${o.what}`),
          ]);
        });
        expect(problems, `${name} while ${chosen ?? "nothing"} is chosen and the target is ${targetMark}`).toEqual([]);
      }
    }
  });
}

for (const width of [320, 390, 700, 1280]) {
  test(`at ${width} px nothing covers anything on the comparison, whatever the two chose now and last time`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const problems = await page.evaluate(async () => {
      const element = document.querySelector('section[aria-label="Two views"]')!;
      const select = (label: string) => [...document.querySelectorAll("label")].find((l) => l.firstChild!.textContent + (l.childNodes[2]?.textContent ?? "") === label || l.textContent!.startsWith(label))!.querySelector("select")!;
      const [self, lead, selfBefore, leadBefore, target] = ["Robin now", "Alex now", "Robin in September", "Alex in September", "Target"].map(select);
      const set = (list: HTMLSelectElement, value: string) => {
        if (list.value === value) return;
        list.value = value;
        list.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const ids = ["mark-1", "mark-2", "mark-3", "mark-4"];
      const found = new Set<string>();
      let checked = 0;
      const look = (state: string) => {
        checked++;
        const outer = element.getBoundingClientRect();
        const boxes = (selector: string) =>
          [...element.querySelectorAll(selector)].flatMap((e) => {
            // Last time's tags step aside while an explanation is open.
            if (!e.checkVisibility({ opacityProperty: true })) return [];
            const what = `${e.className} ${e.textContent}`;
            // A badge is a circle or a diamond, so the corners of its box are empty.
            if (e.matches(".standing")) {
              const { x, y, width, height } = e.getBoundingClientRect();
              return [{ e, what, box: new DOMRect(x + 3, y + 3, width - 6, height - 6) }];
            }
            // A text without a border ends at its letters.
            if (!e.matches(".tip, .target-name, .mark-word > *")) return [{ e, what, box: e.getBoundingClientRect() }];
            const range = document.createRange();
            range.selectNodeContents(e);
            return [...range.getClientRects()].map((box) => ({ e, what, box }));
          });
        const fixed = boxes(".mark-name, .mark-word > *, .mark-choice:not([data-taken]) .mark-point, .standing, .before-tag");
        const open = boxes("[data-near] > :is(.tip, .target-name)");
        const all = [...fixed, ...open];
        for (const a of all) {
          if (a.box.left < outer.left || a.box.right > outer.right || a.box.bottom > outer.bottom) found.add(`${a.what} leaves the stage: ${state}`);
          for (const b of all) {
            if (a.e === b.e || a.what >= b.what) continue;
            const [x, y] = [Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left), Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)];
            if (x > 0.5 && y > 0.5) found.add(`${a.what} covers ${b.what}: ${state}`);
          }
        }
      };
      for (const near of [undefined, ...ids]) {
        set(target!, near ?? "mark-3");
        if (near) element.querySelector<HTMLElement>(`[data-at="${near}"] .mark-label`)!.focus();
        await new Promise(requestAnimationFrame);
        for (const a of ids)
          for (const b of ids)
            for (const c of ids)
              for (const d of ids) {
                set(self!, a), set(lead!, b), set(selfBefore!, c), set(leadBefore!, d);
                await Promise.resolve(); // React has drawn it by then
                const tags = Number(a !== c) + Number(b !== d);
                if (element.querySelectorAll(".before-tag").length !== tags) throw new Error("The page has not changed yet.");
                look(`now ${a} ${b}, before ${c} ${d}, open ${near ?? "nothing"}`);
              }
      }
      return { checked, found: [...found] };
    });
    expect(problems.checked).toBe(5 * 256);
    expect(problems.found.length, problems.found.slice(0, 12).join("\n")).toBe(0);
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

  // The line does not swell or glide either. Only the ring is there, at once.
  const [aware, deliberate] = [await marker(page, "mark-2"), await marker(page, "mark-3")];
  await page.mouse.move((aware.x + deliberate.x) / 2, (aware.y + deliberate.y) / 2);
  await expect(swell(page)).toHaveAttribute("d", "");
  await page.mouse.move(deliberate.x, deliberate.y);
  await expect(swell(page)).toHaveAttribute("d", /^M/);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`every mark has a stage colour of its own, and pointing at a mark changes none, ${colorScheme}`, async ({ page }) => {
    await stillIn(page, colorScheme);
    const colour = () => stage(page).evaluate((e) => getComputedStyle(e).backgroundColor);
    const seen = [await colour()];
    await mark(page, "Deliberate").hover();
    expect(await colour()).toBe(seen[0]);
    for (const { name } of scale.marks) {
      await mark(page, name).check();
      seen.push(await colour());
    }
    expect(new Set(seen).size).toBe(5);
  });

  test(`text and symbols have enough contrast on every stage, ${colorScheme}`, async ({ page }) => {
    await stillIn(page, colorScheme);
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
            ...[...element.querySelectorAll(".label, .title, .button-quiet, .mark-word > *, .mark-name, .tip, .target-name")].map(
              (e): [string, string, string, number] => [e.className, style(e).color, ground, 4.5],
            ),
            ...[...element.querySelectorAll(".curve-line path:not([class])")].map((e): [string, string, string, number] => ["line", style(e).stroke, ground, 3]),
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
    }
    expect(weak).toEqual([]);
  });
}

test("a behaviour can be pinned and can differ, and both can be taken back", async ({ page }) => {
  const list = page.getByRole("region", { name: "Behaviours", exact: true });
  const item = list.getByRole("listitem").first();
  await expect(item.locator("input")).toHaveCount(0);
  await item.getByRole("button", { name: /^Pin: / }).click();
  await item.getByRole("button", { name: "Focus" }).click();
  await item.getByRole("button", { name: /^Differs: / }).click();
  // The mark of the skill itself is no difference.
  await expect(item.getByRole("group").getByRole("button")).toHaveText(["Unaware", "Aware", "Intuitive"]);
  await item.getByRole("button", { name: "Aware", exact: true }).click();
  await item.getByLabel(/^What did you see/).fill("Once");
  await expect(item.getByRole("button")).toHaveText(["Focus", "Aware"]);
  for (const name of [/^Focus, change/, /^Differs, Aware, change/]) {
    await item.getByRole("button", { name }).click();
    await item.getByRole("button", { name: "Remove" }).click();
  }
  await expect(item.locator("input")).toHaveCount(0);
  await expect(item.getByRole("button")).toHaveText(["Pin", "Differs"]);
});

test("the design loads from no other server", async ({ page, baseURL }) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("design.html", { waitUntil: "networkidle" });
  expect(requests.filter((url) => !url.startsWith(baseURL!) && !url.startsWith("data:"))).toEqual([]);
});
