import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  assessmentRecord,
  focusRecord,
  InvalidDataError,
  parseAssessment,
  parseProfile,
  type Assessment,
  type SavedRecord,
} from "../src/core/index.ts";

export const profileNames = ["software-engineer", "data-scientist"];

/** A fresh copy of a generated profile file, free to change in a test. */
export function profileJson(name: string): any {
  return JSON.parse(readFileSync(new URL(`../docs/profiles/${name}.json`, import.meta.url), "utf8"));
}

/** An assessment of Robin, from an invented team. `marks` maps skill id to mark id. */
export function assessmentJson(by: string, marks: Record<string, string>): any {
  return {
    person: "robin",
    by,
    date: "2026-03-31",
    profileId: "software-engineer",
    levelId: "mid",
    scale: { id: "four-stages", version: 1 },
    marks: Object.entries(marks).map(([skillId, markId]) => ({ skillId, markId })),
  };
}

export function assess(by: string, marks: Record<string, string>): Assessment {
  return parseAssessment(assessmentJson(by, marks));
}

/** Asserts that `run` reports exactly one problem, and that it matches. */
export function rejects(run: () => unknown, problem: RegExp): void {
  assert.throws(run, (e) => {
    assert.ok(e instanceof InvalidDataError, String(e));
    assert.equal(e.problems.length, 1, e.message);
    assert.match(e.problems[0]!, problem);
    return true;
  });
}

export const softwareEngineer = parseProfile(profileJson("software-engineer"));

/** Robin's own assessment, the lead's, and the focus skills. Together they use every part of a record. */
export function sampleRecords(): SavedRecord[] {
  const flag = (skillId: string, kind: string) => {
    const { id: behaviourId, text: behaviour } = softwareEngineer.requirements.find((r) => r.skill.id === skillId)!.skill.behaviours[0]!;
    return { skillId, behaviourId, behaviour, flag: kind };
  };
  const { behaviourId, behaviour } = flag("testing", "focus");
  const self = parseAssessment({
    ...assessmentJson("self", { "code-review": "mark-3", "small-changes": "mark-4" }),
    behaviours: [
      { ...flag("code-review", "strength"), markId: "mark-4", comment: "Praised by two authors" },
      flag("small-changes", "focus"),
    ],
    notes: [{ text: "Paired with Kim on the release", skillId: "testing" }, { text: "Ein ruhiges Quartal 🌱" }],
  });
  return [
    assessmentRecord("7b0c2f0e-4c1d-4d5e-9a57-0d1f6a1b2c01", self, softwareEngineer),
    assessmentRecord("7b0c2f0e-4c1d-4d5e-9a57-0d1f6a1b2c02", assess("lead", { "code-review": "mark-2" }), softwareEngineer),
    focusRecord(
      "7b0c2f0e-4c1d-4d5e-9a57-0d1f6a1b2c03",
      {
        person: "robin",
        date: "2026-04-02",
        profileId: "software-engineer",
        levelId: "mid",
        skills: [{ skillId: "testing", behaviours: [{ behaviourId, behaviour }], firstStep: "Write the next bug fix test first" }],
      },
      softwareEngineer,
    ),
  ];
}
