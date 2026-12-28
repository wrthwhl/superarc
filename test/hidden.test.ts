import assert from "node:assert/strict";
import { test } from "node:test";
import { assessmentRecord, isHidden, parseAssessment, type SavedRecord } from "../src/core/index.ts";
import { assessmentJson, sampleRecords, softwareEngineer } from "./helpers.ts";

const both = { "code-review": "mark-2", testing: "mark-3" };

function record(by: string, marks: Record<string, string>, changes = {}): SavedRecord {
  const assessment = parseAssessment({ ...assessmentJson(by, marks), ...changes }); // dated 2026-03-31
  return assessmentRecord(crypto.randomUUID(), assessment, softwareEngineer);
}
const received = (r: SavedRecord): SavedRecord => ({ ...r, received: true });
const theirs = received(record("self", both));

test("one's own assessment is never hidden", () => {
  const own = record("self", both);
  assert.equal(isHidden(own, [own]), false);
});

test("focus skills are never hidden", () => {
  const focus = received(sampleRecords()[2]!);
  assert.equal(isHidden(focus, [focus]), false);
});

const cases: [string, SavedRecord[], boolean][] = [
  ["nobody else has marked", [], true],
  ["the lead has marked one of two skills", [record("lead", { testing: "mark-1" })], true],
  ["the lead has marked both skills", [record("lead", both)], false],
  ["the lead has marked more skills", [record("lead", { ...both, "small-changes": "mark-1" })], false],
  ["the lead marked 30 days before", [record("lead", both, { date: "2026-03-01" })], false],
  ["the lead marked 30 days after", [record("lead", both, { date: "2026-04-30" })], false],
  ["the lead only marked in an earlier review", [record("lead", both, { date: "2026-02-28" })], true],
  ["the lead marked someone else", [record("lead", both, { person: "kim" })], true],
  ["the lead marked another level", [record("lead", both, { levelId: "senior" })], true],
  ["there is only another one by the same person", [record("self", both)], true],
  ["both came in a hand-over, so both are done", [received(record("lead", both))], false],
];
for (const [when, others, hidden] of cases) {
  test(`a received assessment is ${hidden ? "hidden" : "open"} when ${when}`, () => {
    assert.equal(isHidden(theirs, [theirs, ...others]), hidden);
  });
}

test("the lead's marks are hidden from the person in the same way", () => {
  const lead = received(record("lead", both));
  assert.equal(isHidden(lead, [lead]), true);
  assert.equal(isHidden(lead, [lead, record("self", both)]), false);
});
