import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { assessmentRecord, focusRecord, parseAssessment, readFile, type SavedRecord } from "../src/core/index.ts";
import { softwareEngineer } from "../test/helpers.ts";

export const mark = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(`^${name}`) });
export const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
/** The skill buttons above the marking screen */
export const skills = (page: Page) => page.locator(".skill-button");

/** Sets up a review of Robin by Alex, as a software engineer at the middle level. */
export async function setUp(page: Page) {
  await page.goto("");
  await page.getByRole("combobox", { name: "Role" }).selectOption("software-engineer");
  await page.getByLabel("Who is it about?").fill("Robin");
  await page.getByLabel("Your name, as their lead").fill("Alex");
  await page.locator("[name=level][value=mid]").check();
  await page.getByRole("button", { name: "Set up" }).click();
}

/** Marks every skill from the open one to the last, and stops before "Finish". */
export async function markRest(page: Page, names = ["Deliberate"]) {
  for (let i = 0; ; i++) {
    await mark(page, names[i % names.length]!).check();
    const next = page.getByRole("button", { name: "Next skill" });
    if ((await next.count()) === 0) return;
    const title = page.getByRole("heading", { level: 1 });
    const before = await title.textContent();
    await next.click();
    // The next skill has arrived once the title has changed.
    await page.waitForFunction((before) => document.querySelector("main h1")?.textContent !== before, before);
  }
}

export async function openFile(page: Page, label: string, content: string | Buffer) {
  await page.getByLabel(label).setInputFiles({ name: "file.json", mimeType: "application/json", buffer: Buffer.from(content) });
}

/** The file that a button saves, read again */
export async function download(page: Page, button: Locator) {
  const [file] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const text = readFileSync(await file.path(), "utf8");
  return { name: file.suggestedFilename(), text, content: readFile(text) };
}

const recordId = (n: number) => `7b0c2f0e-4c1d-4d5e-9a57-0d1f6a1b2d0${n}`;
/** The address of the comparison in December */
export const comparison = `#${recordId(4)}/compare`;

/**
 * Robin and Alex, both invented, in September and December. In December they differ most on the changes, agree on
 * writing, and both picked the same behaviour of writing as in September.
 */
export function twoReviews(): SavedRecord[] {
  const skillIds = ["code-review", "small-changes", "testing", "software-design", "communicating-technical-work"];
  const picked = (skillId: string, behaviourId: string) => {
    const { text } = softwareEngineer.requirements.find((r) => r.skill.id === skillId)!.skill.behaviours.find((b) => b.id === behaviourId)!;
    return { skillId, behaviourId, behaviour: text };
  };
  const view = (n: number, by: string, date: string, marks: number[], behaviours: object[], notes: Record<string, string>) =>
    assessmentRecord(
      recordId(n),
      parseAssessment({
        person: "Robin",
        by,
        lead: "Alex",
        date,
        profileId: softwareEngineer.id,
        levelId: "mid",
        scale: { id: softwareEngineer.scale.id, version: softwareEngineer.scale.version },
        marks: marks.map((mark, i) => ({ skillId: skillIds[i], markId: `mark-${mark}` })),
        behaviours,
        notes: Object.entries(notes).map(([skillId, text]) => ({ skillId, text })),
      }),
      softwareEngineer,
    );
  const conclusionFirst = { ...picked("communicating-technical-work", "conclusion-first"), flag: "focus" };
  const splits = picked("small-changes", "splits-large-work");
  return [
    view(1, "self", "2026-09-28", [3, 2, 2, 3, 2], [conclusionFirst, { ...splits, flag: "focus" }], {
      "communicating-technical-work": "I tend to tell the story in order.",
      "small-changes": "I split when someone asks me to.",
    }),
    view(2, "lead", "2026-09-29", [3, 1, 2, 2, 2], [conclusionFirst], {
      "small-changes": "The import change was hard to follow.",
    }),
    focusRecord(
      recordId(3),
      {
        person: "Robin",
        assessments: { self: recordId(1), lead: recordId(2) },
        date: "2026-09-30",
        profileId: softwareEngineer.id,
        levelId: "mid",
        skills: [
          {
            skillId: "small-changes",
            behaviours: [{ behaviourId: splits.behaviourId, behaviour: splits.behaviour }],
            firstStep: "List the parts first, and send one of them alone.",
          },
        ],
      },
      softwareEngineer,
    ),
    view(
      4,
      "self",
      "2026-12-28",
      [4, 4, 2, 3, 2],
      [conclusionFirst, { ...picked("software-design", "designs-for-failure"), markId: "mark-2" }],
      { "code-review": "I link the reason in most comments.", "small-changes": "Most changes are small now." },
    ),
    view(5, "lead", "2026-12-29", [3, 2, 3, 3, 2], [conclusionFirst, { ...splits, flag: "focus", comment: "The export could have been five changes." }], {
      "small-changes": "The export arrived as one change of 1,900 lines.",
      "communicating-technical-work": "In the October update, the delay was in the last paragraph.",
    }),
  ];
}

/** What sticks out sideways, and text with too little contrast (WCAG 2.2, 1.4.3). The marks on the stage have their own test. */
export function problemsOn(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
    const context = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
    const pixel = (...colors: string[]) => {
      context.clearRect(0, 0, 1, 1);
      for (const color of colors) {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
      }
      return [...context.getImageData(0, 0, 1, 1).data];
    };
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const grounds = (e: Element | null): string[] => {
      // The circle or diamond of a person is drawn behind their letter.
      if (e?.matches(".person")) return [getComputedStyle(e, "::before").backgroundColor];
      const found: string[] = [];
      for (; e; e = e.parentElement) {
        const color = getComputedStyle(e).backgroundColor;
        found.unshift(color);
        if (pixel(color)[3] === 255) break;
      }
      return found;
    };
    const problems: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) problems.push(`the page is ${document.documentElement.scrollWidth} px wide`);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const element = walker.currentNode.parentElement!;
      const text = walker.currentNode.textContent!.trim();
      if (!text || element.closest("script, style, noscript, .sr-only") || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const ground = grounds(element);
      const [low, high] = [luminance(pixel(...ground, getComputedStyle(element).color)), luminance(pixel(...ground))].sort((a, b) => a - b);
      const contrast = (high! + 0.05) / (low! + 0.05);
      if (contrast < 4.5) problems.push(`"${text.slice(0, 40)}" has a contrast of ${contrast.toFixed(2)}`);
    }
    return problems;
  });
}
