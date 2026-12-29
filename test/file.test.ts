import assert from "node:assert/strict";
import { test } from "node:test";
import { importFile, readFile, withOnly, writeFile, type AssessmentRecord, type FocusRecord, type RecordStore, type SavedRecord } from "../src/core/index.ts";
import { rejects, sampleRecords } from "./helpers.ts";

const now = new Date("2026-04-03T10:00:00Z");
const backup = (records = sampleRecords()) => writeFile("backup", records, now);

/** Also shows that the core works with a store that is not the browser's. */
function memoryStore(records: SavedRecord[] = []): RecordStore {
  const saved = new Map(records.map((r) => [r.id, r]));
  return {
    list: async () => [...saved.values()],
    save: async (changed) => changed.forEach((r) => saved.set(r.id, r)),
    remove: async (id) => void saved.delete(id),
  };
}

test("a backup restores everything in an empty store", async () => {
  const store = memoryStore();
  const result = await importFile(backup(), store);
  assert.equal(result.kind, "backup");
  assert.deepEqual(await store.list(), sampleRecords());
  assert.equal(backup(await store.list()), backup());
});

test("importing the same file twice adds nothing", async () => {
  const store = memoryStore(sampleRecords());
  // Another program may write the fields in another order. That is no difference.
  const reversed = JSON.parse(backup(), (_, v) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v,
  );
  const result = await importFile(JSON.stringify(reversed), store);
  assert.deepEqual([result.added.length, result.unchanged.length, result.different.length], [0, 3, 0]);
});

test("a hand-over with fewer notes never replaces the saved record", async () => {
  const [self, lead] = sampleRecords();
  const store = memoryStore([self!]);
  const handOver = writeFile("hand-over", [withOnly(self!, { comments: new Set(), notes: new Set() }), lead!], now);

  const result = await importFile(handOver, store);
  assert.equal(result.kind, "hand-over");
  assert.deepEqual(result.unchanged.map((r) => r.id), [self!.id]);
  assert.deepEqual(await store.list(), [self, { ...lead, received: true }]);
});

test("what came from the other person is replaced by a fuller or later version, and by nothing else", async () => {
  const [self, , chose] = sampleRecords() as [AssessmentRecord, AssessmentRecord, FocusRecord];
  const short = withOnly(self, { comments: new Set(), notes: new Set() });
  const at = (changedAt: string, date = chose.focus.date): FocusRecord => ({ ...chose, focus: { ...chose.focus, date, changedAt } });
  const [early, late] = [at("2026-04-02T10:00:00Z"), at("2026-04-05T10:00:00Z")];
  const store = memoryStore();
  const open = async (...records: SavedRecord[]) => {
    const { added, updated, unchanged, different } = await importFile(writeFile("hand-over", records, now), store);
    return [added, updated, unchanged, different].map((r) => r.length);
  };
  assert.deepEqual(await open(short, early), [2, 0, 0, 0]);
  assert.deepEqual(await open(self, late), [0, 2, 0, 0]);
  assert.deepEqual(await open(short, early), [0, 0, 2, 0]);
  assert.deepEqual(await store.list(), [{ ...self, received: true }, { ...late, received: true }]);

  // One's own are never replaced, not even by more of the same.
  const own = memoryStore([short, early]);
  assert.equal((await importFile(writeFile("hand-over", [self, late], now), own)).different.length, 2);
  assert.deepEqual(await own.list(), [short, early]);
});

test("a hand-over that says something else than the saved record is reported, and replaces nothing", async () => {
  const change = async (edit: (assessment: any) => void) => {
    const [saved] = sampleRecords();
    const theirs: any = structuredClone(withOnly(saved as AssessmentRecord, { comments: new Set(), notes: new Set([0]) }));
    edit(theirs.assessment);
    const store = memoryStore([saved!]);
    const { different } = await importFile(writeFile("hand-over", [theirs], now), store);
    assert.deepEqual(await store.list(), [saved]);
    return different.length;
  };
  assert.equal(await change(() => {}), 0);
  assert.equal(await change((a) => (a.marks[0].markId = "mark-1")), 1);
  assert.equal(await change((a) => (a.notes[0].text = "Something else")), 1);
  assert.equal(await change((a) => a.behaviours.pop()), 1);
});

test("only a hand-over marks its records as received, and a backup keeps that", async () => {
  const lead = memoryStore();
  await importFile(writeFile("hand-over", sampleRecords(), now), lead);
  assert.deepEqual((await lead.list()).map((r) => r.received), [true, true, true]);

  const restored = memoryStore();
  await importFile(backup(await lead.list()), restored);
  assert.deepEqual(await restored.list(), await lead.list());

  // Getting one's own record back from the other person is no difference.
  const own = memoryStore(sampleRecords());
  const result = await importFile(writeFile("hand-over", await lead.list(), now), own);
  assert.equal(result.unchanged.length, 3);
  assert.deepEqual(await own.list(), sampleRecords());
});

test("a file with one broken record adds none of the others", async () => {
  const file = JSON.parse(backup());
  file.records[2].focus.date = "2026-02-30";
  const store = memoryStore();
  await assert.rejects(importFile(JSON.stringify(file), store), /records\.2\.focus\.date/);
  assert.deepEqual(await store.list(), []);
});

/** The same records as an app with version 1 of the format wrote them. */
function version1(records = sampleRecords()): any {
  const file = JSON.parse(backup(records));
  file.version = 1;
  for (const { type, assessment } of file.records) {
    if (type !== "assessment") continue;
    const { behaviours, ...rest } = assessment;
    const flags = behaviours.map(({ skillId, behaviourId, behaviour, flag }: any) => ({ skillId, behaviourId, behaviour, kind: flag }));
    Object.assign(assessment, { ...rest, flags });
    delete assessment.behaviours;
  }
  return file;
}

test("a file from version 1 is read, with its flags", () => {
  const expected = sampleRecords().map((r) =>
    r.type === "assessment"
      ? { ...r, assessment: { ...r.assessment, behaviours: r.assessment.behaviours.map(({ markId: _, comment: __, ...b }) => b) } }
      : r,
  );
  const { version, records } = readFile(JSON.stringify(version1()));
  assert.equal(version, 3);
  assert.deepEqual(records, expected);
});

test("a file from version 2 is read as it is", () => {
  const file = JSON.parse(backup());
  assert.deepEqual(readFile(JSON.stringify({ ...file, version: 2 })), file);
});

test("a damaged file from version 1 is still refused", () => {
  const file = version1();
  file.records[0].assessment.flags = [null];
  rejects(() => readFile(JSON.stringify(file)), /records\.0\.assessment\.behaviours\.0/);
});

test("an unfinished assessment can be backed up, but not handed over", () => {
  const [self] = sampleRecords();
  const draft: SavedRecord = { ...self!, draft: true } as SavedRecord;
  assert.deepEqual(readFile(writeFile("backup", [draft], now)).records, [draft]);
  rejects(() => readFile(writeFile("hand-over", [draft], now)), /unfinished/);
});

const changed = (change: (file: any) => void) => {
  const file = JSON.parse(backup());
  change(file);
  return JSON.stringify(file);
};
const refused: [string, string, RegExp][] = [
  ["an empty file", "", /damaged, incomplete/],
  ["a file cut short", backup().slice(0, -40), /damaged, incomplete/],
  ["JSON from elsewhere", `{"version": 1}`, /not from Superarc/],
  ["JSON that is not an object", "null", /not from Superarc/],
  ["a newer format, without listing its other differences", changed((f) => { f.version = 4; f.extra = []; }), /newer version/],
  ["an unknown kind", changed((f) => (f.kind = "copy")), /^kind: /],
  ["one id used twice", changed((f) => (f.records[1].id = f.records[0].id)), /appears twice/],
  ["a field this version does not know", changed((f) => (f.records[0].secret = 1)), /secret/],
];
for (const [what, text, problem] of refused) {
  test(`refuses ${what}`, () => rejects(() => readFile(text), problem));
}
