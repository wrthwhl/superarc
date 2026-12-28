import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { InvalidDataError, parseAssessment, type Assessment } from "../src/core/index.ts";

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
