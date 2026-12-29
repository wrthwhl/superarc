// The parts of the app that decide something and need no browser.
import assert from "node:assert/strict";
import test from "node:test";
import { assessmentRecord, type AssessmentRecord } from "../src/core/index.ts";
import { profileFor, reviewsOf, skillsOf, waitsFor } from "../src/app/review.ts";
import { addressOf, routeOf, type Route } from "../src/app/routes.ts";
import { assess, softwareEngineer } from "./helpers.ts";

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
