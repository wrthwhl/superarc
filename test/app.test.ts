// The parts of the app that decide something and need no browser.
import assert from "node:assert/strict";
import test from "node:test";
import { assessmentRecord, parseAssessment, type AssessmentRecord, type FocusRecord, type Pair } from "../src/core/index.ts";
import { comparedSkills, dayOf, focusOf, monthBefore, profileFor, resultOf, reviewsOf, skillsOf, waitsFor } from "../src/app/review.ts";
import { addressOf, routeOf, type Route } from "../src/app/routes.ts";
import { assess, assessmentJson, sampleRecords, softwareEngineer } from "./helpers.ts";

const id = "7b0c2f0e-4c1d-4d5e-9a57-0d1f6a1b2c01";
const record = (by: "self" | "lead", change: Partial<AssessmentRecord> = {}): AssessmentRecord => ({
  ...assessmentRecord(crypto.randomUUID(), assess(by, { testing: "mark-2" }), softwareEngineer),
  ...change,
});

const routes: Route[] = [
  { page: "home" },
  { page: "invite", invite: { person: "Zoë & Co = 1", lead: "Alex #2", profileId: "software-engineer", levelId: "mid" } },
  { page: "start", id },
  { page: "finished", id },
  { page: "mark", id, skillId: "testing" },
  { page: "compare", id },
  { page: "compare", id, skillId: "testing" },
  { page: "focus", id },
];
for (const route of routes) {
  test(`an address leads back to its page: ${addressOf(route)}`, () => assert.deepEqual(routeOf(addressOf(route)), route));
}

test("an address that makes no sense leads to the first page", () => {
  for (const address of ["", "#nothing", "#for=Robin&by=Alex", "#for=%20&by=Alex&role=a&level=b", "#../../x"]) {
    assert.deepEqual(routeOf(address), { page: "home" }, address);
  }
});

test("an address never repeats that someone has only just finished", () => {
  assert.deepEqual(routeOf(addressOf({ page: "finished", id, now: true })), { page: "finished", id });
});

test("a mark is measured against the behaviours at the person's level", () => {
  const texts = (level: string) => skillsOf(softwareEngineer, level).map((s) => s.behaviours.length);
  assert.ok(texts("junior").every((n) => n > 0));
  assert.notDeepEqual(texts("junior"), texts("senior"));
});

test("a review cannot go on with a profile, level or scale that the catalogue no longer has", () => {
  const about = { profileId: "software-engineer", levelId: "mid", scale: { id: "four-stages", version: 1 } };
  assert.equal(profileFor([softwareEngineer], about), softwareEngineer);
  assert.equal(profileFor([softwareEngineer], { ...about, profileId: "gone" }), undefined);
  assert.equal(profileFor([softwareEngineer], { ...about, levelId: "gone" }), undefined);
  assert.equal(profileFor([softwareEngineer], { ...about, scale: { id: "four-stages", version: 2 } }), undefined);
});

test("a received assessment has a line of its own only until there is an answer to it", () => {
  const theirs = record("self", { received: true });
  const own = record("lead", { draft: true });
  assert.deepEqual(reviewsOf([theirs]), [theirs]);
  assert.deepEqual(reviewsOf([theirs, own]), [own]);
});

test("in a shared browser, the first to finish waits for the other", () => {
  const self = record("self");
  const lead = record("lead", { draft: true });
  assert.equal(waitsFor(self, [self]), undefined);
  assert.equal(waitsFor(self, [self, lead]), lead);
  assert.equal(waitsFor(lead, [self, lead]), undefined);
  const { draft: _, ...done } = lead;
  assert.equal(waitsFor(self, [self, done]), undefined);
});

/** Two views of Robin. `behaviours` gives the lead's behaviours, by skill, a mark of their own. */
function pair(self: Record<string, string>, lead: Record<string, string>, behaviours: Record<string, string> = {}): Pair {
  const of = (by: string, marks: Record<string, string>, extra = {}) =>
    assessmentRecord(crypto.randomUUID(), parseAssessment({ ...assessmentJson(by, marks), ...extra }), softwareEngineer);
  const picked = Object.entries(behaviours).map(([skillId, markId]) => {
    const { id, text } = softwareEngineer.requirements.find((r) => r.skill.id === skillId)!.skill.behaviours[0]!;
    return { skillId, behaviourId: id, behaviour: text, markId };
  });
  return { self: of("self", self), lead: of("lead", lead, { behaviours: picked }) };
}

test("the largest differences lead the conversation", () => {
  const compared = comparedSkills(
    pair(
      { "code-review": "mark-2", "small-changes": "mark-2", testing: "mark-3", "software-design": "mark-4" },
      { "code-review": "mark-2", "small-changes": "mark-2", testing: "mark-2", "software-design": "mark-2" },
      { "small-changes": "mark-4" },
    ),
    softwareEngineer,
  );
  assert.deepEqual(
    compared.map((s) => [s.id, s.isSame, s.differs]),
    [
      ["software-design", false, false],
      ["testing", false, false],
      ["small-changes", true, true],
      ["code-review", true, false],
    ],
  );
});

test("a skill that only one of the two marked is neither the same nor lost", () => {
  const [skill] = comparedSkills(pair({ testing: "mark-3" }, { testing: "mark-3", "code-review": "mark-1" }), softwareEngineer).filter((s) => s.id === "code-review");
  assert.deepEqual([skill?.isSame, skill?.chosen], [false, { self: undefined, lead: "mark-1" }]);
});

test("two views can still be compared when the catalogue no longer has their profile", () => {
  const compared = comparedSkills(pair({ testing: "mark-1" }, { testing: "mark-3" }), undefined);
  assert.deepEqual(compared.map((s) => [s.name, s.target]), [["Testing", undefined]]);
});

const [wrote, , chose] = sampleRecords() as [AssessmentRecord, AssessmentRecord, FocusRecord];

test("the focus skills belong to the two assessments they came from", () => {
  const both: Pair = { self: record("self"), lead: record("lead") };
  const focus = { ...chose, focus: { ...chose.focus, assessments: { self: both.self.id, lead: both.lead.id } } };
  assert.equal(focusOf(both, [chose, focus]), focus);
  assert.equal(focusOf({ ...both, lead: record("lead") }, [chose, focus]), undefined);
  // When each of the two saved their own, the later ones count.
  const later = { ...focus, id: crypto.randomUUID(), focus: { ...focus.focus, changedAt: "2026-04-03T10:00:00Z" } };
  assert.equal(focusOf(both, [later, focus]), later);
  assert.equal(focusOf(both, [focus, later]), later);
});

test("the result goes to the other person, and never takes along what its sender kept back", () => {
  const lead = record("lead");
  const toPerson = resultOf({ self: { ...wrote, received: true }, lead }, chose);
  assert.deepEqual(toPerson, { to: "self", records: [wrote, lead, chose], isComplete: true });

  const toLead = resultOf({ self: wrote, lead: { ...lead, received: true } }, chose);
  assert.equal(toLead.to, "lead");
  assert.equal(toLead.isComplete, false);
  assert.doesNotMatch(JSON.stringify(toLead.records), /Paired with Kim|Praised|ruhiges/);
  assert.equal(resultOf({ self: record("self"), lead: { ...lead, received: true } }, chose).isComplete, true);
});

test("a month needs its year only when it is long ago", () => {
  assert.equal(monthBefore("2026-09-28", "2026-12-28"), "September");
  assert.equal(monthBefore("2025-12-20", "2026-12-28"), "December 2025");
  assert.equal(dayOf("2027-01-12"), "12 January 2027");
});
