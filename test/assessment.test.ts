import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAssessment } from "../src/core/index.ts";
import { assessmentJson, profileJson, rejects } from "./helpers.ts";

const valid = () => assessmentJson("self", { "code-review": "mark-3", testing: "mark-2" });

test("reads an assessment with picked behaviours and notes", () => {
  const { id: behaviourId, text: behaviour } = profileJson("software-engineer").profile.requirements[0].skill.behaviours[0];
  const json = {
    ...valid(),
    lead: "Alex",
    behaviours: [{ skillId: "code-review", behaviourId, behaviour, flag: "strength", markId: "mark-4", comment: "Twice in May" }],
    notes: [{ text: "Paired with Kim on the release", skillId: "testing" }, { text: "A calm quarter" }],
  };
  assert.deepEqual(parseAssessment(json), json);
});

test("picked behaviours and notes are optional", () => {
  const a = parseAssessment(valid());
  assert.deepEqual([a.behaviours, a.notes], [[], []]);
});

const picked = { skillId: "testing", behaviourId: "tests-first", behaviour: "Writes a test first", flag: "focus" };

const broken: [string, (a: any) => void, RegExp][] = [
  ["no person", (a) => (a.person = " "), /^person: /],
  ["an unknown author", (a) => (a.by = "peer"), /^by: /],
  ["a date that does not exist", (a) => (a.date = "2026-02-30"), /^date: /],
  ["no level", (a) => delete a.levelId, /^levelId: /],
  ["no scale version", (a) => delete a.scale.version, /^scale\.version: /],
  ["two marks for one skill", (a) => a.marks.push({ skillId: "testing", markId: "mark-4" }), /testing appears twice/],
  ["a number for a mark", (a) => (a.marks[0].markId = 3), /^marks\.0\.markId: /],
  ["an unknown kind of flag", (a) => (a.behaviours = [{ ...picked, flag: "weakness" }]), /^behaviours\.0\.flag: /],
  ["a flag without a behaviour id", (a) => (a.behaviours = [{ ...picked, behaviourId: undefined }]), /^behaviours\.0\.behaviourId: /],
  ["a behaviour with only a comment", (a) => (a.behaviours = [{ ...picked, flag: undefined, comment: "Why?" }]), /^behaviours\.0: .*flag or a mark/],
  [
    "one behaviour flagged both ways, before and after a rewording",
    (a) => (a.behaviours = [picked, { ...picked, behaviour: "Starts with a failing test", flag: "strength" }]),
    /tests-first appears twice/,
  ],
  ["an empty note", (a) => (a.notes = [{ text: "" }]), /^notes\.0\.text: /],
  ["a misspelt field", (a) => (a.note = "Lost otherwise"), /note/],
];

for (const [what, change, problem] of broken) {
  test(`rejects an assessment with ${what}`, () => {
    const json = valid();
    change(json);
    rejects(() => parseAssessment(json), problem);
  });
}
