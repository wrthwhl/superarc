import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { z } from "zod";
import { parseProfile } from "../src/core/index.ts";
import { profileJson, profileNames } from "./helpers.ts";

const profiles = profileNames.map((name) => parseProfile(profileJson(name)));

// Strict, so that a field with an expected answer cannot slip in.
const casesFile = z.strictObject({
  measuredAgainst: z.literal("expected-at-level"),
  scale: z.strictObject({ id: z.string(), version: z.int() }),
  cases: z.array(
    z.strictObject({
      id: z.string().regex(/^case-\d\d$/),
      profileId: z.string(),
      levelId: z.string(),
      skillId: z.string(),
      markId: z.string(),
      by: z.enum(["self", "lead"]),
      note: z.string().trim().min(1),
    }),
  ),
});

const { scale, cases } = casesFile.parse(
  JSON.parse(readFileSync(new URL("../evals/evidence/cases.json", import.meta.url), "utf8")),
);

test("there are 40 evidence cases, with ids and notes of their own", () => {
  assert.equal(cases.length, 40);
  assert.equal(new Set(cases.map((c) => c.id)).size, 40);
  assert.equal(new Set(cases.map((c) => c.note)).size, 40);
});

test("every evidence case fits the catalogue", () => {
  for (const c of cases) {
    const profile = profiles.find((p) => p.id === c.profileId);
    assert.ok(profile, `${c.id}: unknown profile ${c.profileId}`);
    assert.deepEqual({ id: profile.scale.id, version: profile.scale.version }, scale, `${c.id}: other scale`);
    assert.ok(profile.levels.some((l) => l.id === c.levelId), `${c.id}: unknown level ${c.levelId}`);
    assert.ok(profile.requirements.some((r) => r.skill.id === c.skillId), `${c.id}: ${c.skillId} is not in ${c.profileId}`);
    assert.ok(profile.scale.marks.some((m) => m.id === c.markId), `${c.id}: unknown mark ${c.markId}`);
  }
});
