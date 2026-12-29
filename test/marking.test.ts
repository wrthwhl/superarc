import assert from "node:assert/strict";
import { test } from "node:test";
import { behavioursAt, finish, markOf, noteOf, ownMark, pick, pickedOf, setMark, setNote } from "../src/core/index.ts";
import { assess, softwareEngineer } from "./helpers.ts";

const testing = softwareEngineer.requirements.find((r) => r.skill.id === "testing")!.skill;
const [first, second] = testing.behaviours as [any, any];
const start = assess("self", {});

test("a mark is set, changed and cleared, and the rest stays", () => {
  let a = setMark(setNote(start, "testing", "It went well"), "testing", "mark-2");
  a = setMark(a, "code-review", "mark-3");
  a = setMark(a, "testing", "mark-4");
  assert.deepEqual(a.marks, [{ skillId: "testing", markId: "mark-4" }, { skillId: "code-review", markId: "mark-3" }]);
  a = setMark(a, "testing", undefined);
  assert.equal(markOf(a, "testing"), undefined);
  assert.equal(noteOf(a, "testing"), "It went well");
  assert.deepEqual(start.marks, []); // the original is never changed
});

test("a skill has one note, and an empty one is none", () => {
  const a = setNote(setNote(start, "testing", "One"), "testing", "Two");
  assert.deepEqual(a.notes, [{ text: "Two", skillId: "testing" }]);
  assert.deepEqual(setNote(a, "testing", "  ").notes, []);
});

test("a behaviour can have a flag, a mark of its own or both, with one comment for the two", () => {
  let a = pick(setMark(start, "testing", "mark-2"), "testing", first, { flag: "focus" });
  a = pick(a, "testing", first, { markId: "mark-3" });
  a = pick(a, "testing", first, { comment: "Twice in May" });
  a = pick(a, "testing", first, { flag: undefined });
  assert.deepEqual(a.behaviours, [
    { skillId: "testing", behaviourId: first.id, behaviour: first.text, markId: "mark-3", comment: "Twice in May" },
  ]);
  assert.deepEqual(pick(a, "testing", first, { markId: undefined }).behaviours, []);
});

test("a behaviour's mark rests while it is the same as the skill's, and is dropped at the end", () => {
  let a = pick(setMark(start, "testing", "mark-2"), "testing", first, { markId: "mark-3" });
  a = pick(a, "testing", second, { markId: "mark-3", flag: "strength" });
  const own = (from = a) => ownMark(from, pickedOf(from, "testing", first.id)!);
  assert.equal(own(), "mark-3");
  assert.equal(own(setMark(a, "testing", undefined)), undefined);
  assert.equal(finish(a, "2026-04-01").behaviours.length, 2);

  const same = setMark(a, "testing", "mark-3");
  assert.equal(own(same), undefined);
  assert.equal(own(setMark(same, "testing", "mark-1")), "mark-3");
  const done = finish(same, "2026-04-01");
  assert.equal(done.date, "2026-04-01");
  assert.deepEqual(done.behaviours, [{ skillId: "testing", behaviourId: second.id, behaviour: second.text, flag: "strength" }]);
});

test("only the behaviours up to the level apply", () => {
  const review = softwareEngineer.requirements.find((r) => r.skill.id === "code-review")!.skill;
  const from = (level: string) => behavioursAt(softwareEngineer, review, level).map((b) => b.fromLevel);
  assert.deepEqual(new Set(from("junior")), new Set([undefined]));
  assert.deepEqual(new Set(from("mid")), new Set([undefined, "mid"]));
  assert.equal(from("senior").length, review.behaviours.length);
});
