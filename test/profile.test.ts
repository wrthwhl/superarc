import assert from "node:assert/strict";
import { test } from "node:test";
import { InvalidDataError, parseProfile } from "../src/core/index.ts";
import { profileJson, profileNames, rejects } from "./helpers.ts";

for (const name of profileNames) {
  test(`reads the ${name} profile without losing anything`, () => {
    const json = profileJson(name);
    assert.deepEqual(parseProfile(json), json.profile);
    assert.equal(json.profile.id, name);
  });
}

const broken: [string, (profile: any) => void, RegExp][] = [
  ["a missing name", (p) => delete p.name, /^profile\.name: /],
  ["a malformed id", (p) => (p.id = "Software Engineer"), /^profile\.id: must be a lower-case id/],
  ["a scale version that is not a whole number", (p) => (p.scale.version = 1.5), /^profile\.scale\.version: /],
  ["a mark listed twice", (p) => p.scale.marks.push(p.scale.marks[0]), /mark-1 appears twice/],
  ["a level listed twice", (p) => p.levels.push(p.levels[0]), /junior appears twice/],
  ["a locale that is not one", (p) => (p.levels[1].nameByLocale = { english: "Mid-level" }), /nameByLocale\.english: Invalid key/],
  ["a blank name for a locale", (p) => (p.levels[1].nameByLocale["en-GB"] = " "), /nameByLocale\.en-GB: must not be blank/],
  ["a skill required twice", (p) => p.requirements.push(p.requirements[0]), /code-review appears twice/],
  ["a missing target", (p) => delete p.requirements[0].targets.mid, /code-review has no target for level mid/],
  ["a target for an unknown level", (p) => (p.requirements[0].targets.chief = "mark-3"), /unknown level chief/],
  ["a target that is not on the scale", (p) => (p.requirements[0].targets.mid = "mark-9"), /targets mark-9/],
  [
    "a behaviour from an unknown level",
    (p) => (p.requirements[0].skill.behaviours[0].fromLevel = "chief"),
    /behaviour from unknown level chief/,
  ],
  ["a behaviour without an id", (p) => delete p.requirements[0].skill.behaviours[0].id, /behaviours\.0\.id: /],
  [
    "a behaviour id used twice in a skill",
    (p) => (p.requirements[0].skill.behaviours[1].id = p.requirements[0].skill.behaviours[0].id),
    /judges-design appears twice/,
  ],
  ["a source without https", (p) => (p.requirements[0].skill.sources[0].url = "http://example.org"), /sources\.0\.url: /],
];

for (const [what, change, problem] of broken) {
  test(`rejects a profile with ${what}`, () => {
    const json = profileJson("software-engineer");
    change(json.profile);
    rejects(() => parseProfile(json), problem);
  });
}

test("lists every problem at once", () => {
  const json = profileJson("data-scientist");
  delete json.profile.requirements[0].targets.junior;
  json.profile.requirements[1].targets.mid = "mark-9";
  assert.throws(
    () => parseProfile(json),
    (e) => e instanceof InvalidDataError && e.problems.length === 2,
  );
});

test("rejects data that is not a profile file", () => {
  for (const data of [null, "text", [], {}]) assert.throws(() => parseProfile(data), InvalidDataError);
});
