import assert from "node:assert/strict";
import { test } from "node:test";
import { gapToTarget, localizeProfile } from "../src/core/index.ts";
import { assess, softwareEngineer } from "./helpers.ts";

const withNames = (nameByLocale: Record<string, string>) => ({
  ...softwareEngineer,
  levels: softwareEngineer.levels.map((l) => (l.id === "mid" ? { ...l, name: "Default", nameByLocale } : l)),
});
const mid = (profile: typeof softwareEngineer, language: string | undefined) =>
  localizeProfile(profile, language).levels.find((l) => l.id === "mid")!.name;

const american = withNames({ "en-US": "American", de: "German" });
const cases: [string | undefined, string, string][] = [
  ["en-US", "American", "the exact locale"],
  ["en-us", "American", "any letter case"],
  ["en-US-u-hc-h12", "American", "extra settings in the tag"],
  ["en", "American", "the most likely region when there is none"],
  ["en-AU", "Default", "no name from another region"],
  ["de-AT", "German", "the language when the region has no name"],
  ["nl-NL", "Default", "the default for another language"],
  ["en-US@posix", "Default", "the default for an invalid tag"],
  ["", "Default", "the default for an empty tag"],
  [undefined, "Default", "the default without a language"],
];

for (const [language, expected, what] of cases) {
  test(`a name by locale: ${what} (${language})`, () => assert.equal(mid(american, language), expected));
}

test("the region goes before the language", () => {
  assert.equal(mid(withNames({ en: "English", "en-GB": "British" }), "en-GB"), "British");
});

test("the catalogue calls the middle level Medior, and Mid-level in American and British English", () => {
  assert.deepEqual(["nl-NL", "de-CH", "en-US", "en-GB"].map((l) => mid(softwareEngineer, l)), ["Medior", "Medior", "Mid-level", "Mid-level"]);
});

test("a locale changes names and nothing else", () => {
  const british = localizeProfile(softwareEngineer, "en-GB");
  const { levels: _, ...rest } = softwareEngineer;
  const { levels, ...britishRest } = british;
  assert.deepEqual(britishRest, rest);
  assert.deepEqual(levels.map((l) => l.id), softwareEngineer.levels.map((l) => l.id));

  const marks = assess("self", { testing: "mark-2" });
  assert.deepEqual(gapToTarget(marks, british, "mid"), gapToTarget(marks, softwareEngineer, "mid"));
});
