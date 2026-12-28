import assert from "node:assert/strict";
import { test } from "node:test";
import { compareAssessments, gapToTarget, parseAssessment, parseProfile } from "../src/core/index.ts";
import { assess, assessmentJson, profileJson, profileNames } from "./helpers.ts";

const engineer = parseProfile(profileJson("software-engineer"));

/** Version 2 of the scale drops the lowest mark, so mark-3 moves from third to second place. */
function engineerOnNewScale() {
  const json = profileJson("software-engineer");
  json.profile.scale.version = 2;
  json.profile.scale.marks.shift();
  return parseProfile(json);
}

test("compares self and lead by skill", () => {
  const self = assess("self", { "code-review": "mark-3", testing: "mark-4", "small-changes": "mark-2" });
  const lead = assess("lead", { testing: "mark-2", "code-review": "mark-4", "small-changes": "mark-2" });
  assert.deepEqual(compareAssessments(self, lead, engineer.scale), [
    { skillId: "code-review", self: "mark-3", lead: "mark-4", difference: 1 },
    { skillId: "testing", self: "mark-4", lead: "mark-2", difference: -2 },
    { skillId: "small-changes", self: "mark-2", lead: "mark-2", difference: 0 },
  ]);
});

test("keeps skills that only one side rated", () => {
  const self = assess("self", { "code-review": "mark-3" });
  const lead = assess("lead", { testing: "mark-2" });
  assert.deepEqual(compareAssessments(self, lead, engineer.scale), [
    { skillId: "code-review", self: "mark-3", lead: null, difference: null },
    { skillId: "testing", self: null, lead: "mark-2", difference: null },
  ]);
});

test("refuses to compare different people", () => {
  const self = assess("self", { testing: "mark-3" });
  const lead = parseAssessment({ ...assessmentJson("lead", { testing: "mark-3" }), person: "kim" });
  assert.throws(() => compareAssessments(self, lead, engineer.scale), /different people/);
});

test("refuses assessments made for different levels", () => {
  const self = assess("self", { testing: "mark-3" });
  const lead = parseAssessment({ ...assessmentJson("lead", { testing: "mark-3" }), levelId: "senior" });
  assert.throws(() => compareAssessments(self, lead, engineer.scale), /different profiles or levels/);
});

test("refuses two assessments from the same side", () => {
  const self = assess("self", { testing: "mark-3" });
  assert.throws(() => compareAssessments(self, self, engineer.scale), /Expected a self assessment and a lead/);
});

test("refuses a mark that is not on the scale", () => {
  const self = assess("self", { testing: "mark-9" });
  const lead = assess("lead", { testing: "mark-3" });
  assert.throws(() => compareAssessments(self, lead, engineer.scale), /mark-9 is not a mark/);
});

test("after a scale change, old assessments still compare on the old scale but not on the new one", () => {
  const self = assess("self", { testing: "mark-1" });
  const lead = assess("lead", { testing: "mark-3" });
  const updated = engineerOnNewScale();
  assert.equal(compareAssessments(self, lead, engineer.scale)[0]?.difference, 2);
  assert.throws(() => compareAssessments(self, lead, updated.scale), /version 1, not four-stages version 2/);
  assert.throws(() => gapToTarget(self, updated, "mid"), /version 1, not four-stages version 2/);
});

for (const name of profileNames) {
  test(`gives the gap to target at every level of ${name}`, () => {
    const profile = parseProfile(profileJson(name));
    const skillIds = profile.requirements.map((r) => r.skill.id);
    const [first, second] = skillIds as [string, string, ...string[]];
    const assessment = assess("lead", { [first]: "mark-1", [second]: "mark-4" });

    for (const level of profile.levels) {
      const gaps = gapToTarget(assessment, profile, level.id);
      const steps = (skillId: string, from: number) => {
        const target = profile.requirements.find((r) => r.skill.id === skillId)!.targets[level.id]!;
        return Number(target.replace("mark-", "")) - from;
      };
      assert.deepEqual(gaps.map((g) => g.skillId), skillIds);
      assert.equal(gaps[0]?.gap, steps(first, 1));
      assert.equal(gaps[1]?.gap, steps(second, 4));
      for (const g of gaps.slice(2)) assert.deepEqual([g.mark, g.gap], [null, null]);
    }
  });
}

test("a target does not limit the rating", () => {
  const json = profileJson("software-engineer");
  json.profile.requirements[0].targets.junior = "mark-2";
  const [gap] = gapToTarget(assess("lead", { "code-review": "mark-4" }), parseProfile(json), "junior");
  assert.deepEqual(gap, { skillId: "code-review", mark: "mark-4", target: "mark-2", gap: -2 });
});

test("refuses a level the profile does not have", () => {
  assert.throws(() => gapToTarget(assess("self", {}), engineer, "chief"), /has no level chief/);
});
