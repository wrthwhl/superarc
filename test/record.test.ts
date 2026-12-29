import assert from "node:assert/strict";
import { test } from "node:test";
import { assessmentRecord, focusRecord, localizeProfile, parseRecords, withOnly } from "../src/core/index.ts";
import { assess, profileJson, rejects, sampleRecords, softwareEngineer } from "./helpers.ts";

const json = (): any[] => JSON.parse(JSON.stringify(sampleRecords()));

test("a record carries the wording of its marks, level, skills and behaviours", () => {
  const { wording } = sampleRecords()[1]!;
  const { id, name, levels, scale, requirements } = softwareEngineer;
  const codeReview = requirements.find((r) => r.skill.id === "code-review")!.skill;

  assert.deepEqual(wording, {
    profile: { id, name, levels: levels.map(({ id, name }) => ({ id, name })) },
    scale,
    skills: [{ id: "code-review", name: codeReview.name, behaviours: codeReview.behaviours }],
  });
});

test("a record keeps the level name the person read, and still points to the level's id", () => {
  const record = assessmentRecord(json()[0].id, assess("self", { testing: "mark-3" }), localizeProfile(softwareEngineer, "en-GB"));
  assert.deepEqual(record.wording.profile.levels[1], { id: "mid", name: "Mid-level" });
  assert.deepEqual(parseRecords([record]), [record]);
});

test("saved records are read back unchanged", () => {
  assert.deepEqual(parseRecords(json()), sampleRecords());
});

test("refuses to save an assessment with another profile's wording", () => {
  const other = { ...softwareEngineer, id: "data-scientist" };
  rejects(() => assessmentRecord(json()[0].id, assess("self", { testing: "mark-1" }), other), /profile data-scientist, not software-engineer/);
});

test("refuses to save a mark the scale does not have", () => {
  rejects(() => assessmentRecord(json()[0].id, assess("self", { testing: "mark-9" }), softwareEngineer), /mark-9 has no wording/);
});

const focus = 2;
const broken: [string, (records: any[]) => void, RegExp][] = [
  ["an id that is not random", (r) => (r[0].id = "robin-1"), /^0\.id: /],
  ["an unknown type", (r) => (r[0].type = "goal"), /^0\.type: /],
  ["an unknown level", (r) => (r[0].assessment.levelId = "chief"), /level chief has no wording/],
  ["marks from another scale version", (r) => (r[0].assessment.scale.version = 2), /version 1, not four-stages version 2/],
  ["a skill without wording", (r) => (r[0].assessment.marks[0].skillId = "juggling"), /marks\.0\.skillId: skill juggling has no wording/],
  ["a flag on an unknown behaviour", (r) => (r[0].assessment.behaviours[0].behaviourId = "guesses"), /behaviours\.0\.behaviourId: .*guesses/],
  ["a behaviour's mark the scale does not have", (r) => (r[0].assessment.behaviours[0].markId = "mark-9"), /behaviours\.0\.markId: mark mark-9/],
  ["a note on an unknown skill", (r) => (r[0].assessment.notes[0].skillId = "juggling"), /notes\.0\.skillId: skill juggling/],
  ["no focus skill", (r) => (r[focus].focus.skills = []), /^2\.focus\.skills: /],
  ["a focus skill without a behaviour", (r) => (r[focus].focus.skills[0].behaviours = []), /skills\.0\.behaviours: /],
  ["a focus skill without a first step", (r) => (r[focus].focus.skills[0].firstStep = " "), /skills\.0\.firstStep: /],
  ["a focus skill chosen twice", (r) => r[focus].focus.skills.push(r[focus].focus.skills[0]), /testing appears twice/],
  ["a follow-up before the conversation", (r) => (r[focus].focus.followUp = "2026-04-01"), /the follow-up is before/],
  ["a focus on an unknown behaviour", (r) => (r[focus].focus.skills[0].behaviours[0].behaviourId = "guesses"), /guesses .*no wording/],
];

for (const [what, change, problem] of broken) {
  test(`rejects saved data with ${what}`, () => {
    const records = json();
    change(records);
    rejects(() => parseRecords(records), problem);
  });
}

test("allows three focus skills and no more", () => {
  const skills = profileJson("software-engineer").profile.requirements.slice(0, 4).map(({ skill }: any) => ({
    skillId: skill.id,
    behaviours: [{ behaviourId: skill.behaviours[0].id, behaviour: skill.behaviours[0].text }],
    firstStep: "Start small",
  }));
  const save = (n: number) =>
    focusRecord(
      json()[focus].id,
      { person: "robin", date: "2026-04-02", profileId: "software-engineer", levelId: "mid", skills: skills.slice(0, n) },
      softwareEngineer,
    );
  assert.equal(save(3).wording.skills.length, 3);
  rejects(() => save(4), /focus\.skills: /);
});

test("a hand-over always holds marks, flags and differing behaviours, and only the chosen words", () => {
  const self = sampleRecords()[0]! as any;
  const shared: any = withOnly(self, { comments: new Set(), notes: new Set([1]) });

  assert.deepEqual(shared.assessment.marks, self.assessment.marks);
  assert.deepEqual(shared.assessment.behaviours.map((b: any) => [b.flag, b.markId, b.comment]), [
    ["strength", "mark-4", undefined],
    ["focus", undefined, undefined],
  ]);
  assert.deepEqual(shared.assessment.notes, [{ text: "Ein ruhiges Quartal 🌱" }]);
  assert.doesNotMatch(JSON.stringify(shared), /"testing"|Kim|Praised/); // only the first note mentioned testing
  assert.deepEqual(parseRecords([shared]), [shared]);
  assert.deepEqual(withOnly({ ...self, received: true }, { comments: new Set(), notes: new Set([1]) }), shared);
  assert.deepEqual(withOnly(self, { comments: new Set([0]), notes: new Set([0, 1]) }), self);
});
