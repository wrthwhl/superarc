import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { height } from "../src/app/design/curve.ts";
import { shown } from "../src/app/design/looks.ts";
import { parseProfile } from "../src/core/index.ts";

const folder = new URL("../docs/profiles/", import.meta.url);

test("the design has a look for exactly the marks of every profile", () => {
  for (const name of readdirSync(folder).filter((n) => n.endsWith(".json"))) {
    const { scale } = parseProfile(JSON.parse(readFileSync(new URL(name, folder), "utf8")));
    assert.deepEqual(scale.marks.map((m) => m.id), Object.keys(shown), name);
  }
});

test("the curve is an S: flat at both ends, and steepest between the second and third mark", () => {
  const [a, b, c, d] = [0, 1 / 3, 2 / 3, 1].map(height) as [number, number, number, number];
  assert.equal(a, 0);
  assert.equal(d, 1);
  assert.ok(c - b > 2 * (b - a));
  assert.ok(Math.abs(b - a - (d - c)) < 1e-9);
});
