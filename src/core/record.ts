// What the app saves. The same records go into the browser's storage and into files.
import { z } from "zod";
import { assessment, type Assessment } from "./assessment.ts";
import { focus, type Focus } from "./focus.ts";
import { parse, reportDuplicates } from "./parse.ts";
import { behaviour, id, mark, type Profile } from "./profile.ts";

/**
 * The part of the catalogue a record refers to, as it read when the record was saved.
 * The catalogue changes over time. With this, the record can still be read without it.
 */
const wording = z.strictObject({
  profile: z.strictObject({
    id,
    name: z.string(),
    /** In order, lowest first. */
    levels: z.array(z.strictObject({ id, name: z.string() })).min(1),
  }),
  scale: z.strictObject({ id, version: z.int().min(1), marks: z.array(z.strictObject(mark.shape)).min(2) }),
  /** Only the skills the record mentions, each with all its behaviours, because a mark judges them together. */
  skills: z.array(z.strictObject({ id, name: z.string(), behaviours: z.array(z.strictObject(behaviour.shape)) })),
});
type Wording = z.infer<typeof wording>;

/** Random, so records made in different browsers never share one by accident. */
const recordId = z.uuid();

/** Set when the record came in a hand-over, so from the other person. Absent on one's own. See isHidden. */
const received = z.literal(true).optional();

export const savedRecord = z
  .discriminatedUnion("type", [
    z.strictObject({ id: recordId, type: z.literal("assessment"), received, assessment, wording }),
    z.strictObject({ id: recordId, type: z.literal("focus"), received, focus, wording }),
  ])
  .superRefine(checkReferences);

export type SavedRecord = z.infer<typeof savedRecord>;

/** Checks data from storage. Throws an InvalidDataError that lists every problem. */
export function parseRecords(data: unknown): SavedRecord[] {
  return parse(z.array(savedRecord), data, "saved data");
}

/** Pass the profile the person was rated with, as localizeProfile returned it for the reader. Its present wording is saved along. */
export function assessmentRecord(id: string, assessment: Assessment, profile: Profile): SavedRecord {
  const record = { id, type: "assessment", assessment, wording: wordingFor(skillsRated(assessment), profile) };
  return parse(savedRecord, record, "assessment to save");
}

/** Pass the profile the focus skills were chosen from, as localizeProfile returned it for the reader. Its present wording is saved along. */
export function focusRecord(id: string, focus: Focus, profile: Profile): SavedRecord {
  const record = { id, type: "focus", focus, wording: wordingFor(skillsInFocus(focus), profile) };
  return parse(savedRecord, record, "focus skills to save");
}

/**
 * A copy of a record to hand over, with only some of its flags and notes, given by their position.
 * Wording that only a left-out note needed goes too, since it would give away what the note was about.
 */
export function withOnly(
  { received: _, ...record }: SavedRecord,
  flags: ReadonlySet<number>,
  notes: ReadonlySet<number>,
): SavedRecord {
  if (record.type !== "assessment") return record;
  const assessment = {
    ...record.assessment,
    flags: record.assessment.flags.filter((_, i) => flags.has(i)),
    notes: record.assessment.notes.filter((_, i) => notes.has(i)),
  };
  const used = skillsRated(assessment);
  return {
    ...record,
    assessment,
    wording: { ...record.wording, skills: record.wording.skills.filter((s) => used.has(s.id)) },
  };
}

function skillsRated(a: Assessment): Set<string> {
  const inNotes = a.notes.flatMap((n) => n.skillId ?? []);
  return new Set([...a.marks.map((m) => m.skillId), ...a.flags.map((f) => f.skillId), ...inNotes]);
}

function skillsInFocus(f: Focus): Set<string> {
  return new Set(f.skills.map((s) => s.skillId));
}

function wordingFor(skillIds: Set<string>, { id, name, levels, scale, requirements }: Profile): Wording {
  return {
    profile: { id, name, levels: levels.map(({ id, name }) => ({ id, name })) },
    scale,
    skills: requirements
      .filter((r) => skillIds.has(r.skill.id))
      .map(({ skill }) => ({ id: skill.id, name: skill.name, behaviours: skill.behaviours })),
  };
}

/** Everything a record refers to must be in its wording. Otherwise it could not be read later. */
function checkReferences(record: SavedRecord, ctx: z.RefinementCtx): void {
  const { profile, scale, skills } = record.wording;
  const report = (path: PropertyKey[], message: string) => ctx.addIssue({ code: "custom", path, message });
  const behaviourIds = new Map(skills.map((s) => [s.id, s.behaviours.map((b) => b.id)]));

  reportDuplicates(ctx, skills.map((s) => s.id), (i) => ["wording", "skills", i, "id"]);

  const { profileId, levelId } = record.type === "assessment" ? record.assessment : record.focus;
  if (profileId !== profile.id) report([record.type, "profileId"], `the wording is for profile ${profile.id}, not ${profileId}`);
  if (!profile.levels.some((l) => l.id === levelId)) report([record.type, "levelId"], `level ${levelId} has no wording`);

  const checkSkill = (path: PropertyKey[], skillId: string) => {
    if (!behaviourIds.has(skillId)) report(path, `skill ${skillId} has no wording`);
  };
  const checkBehaviour = (path: PropertyKey[], skillId: string, behaviourId: string) => {
    if (behaviourIds.get(skillId)?.includes(behaviourId) === false) {
      report(path, `behaviour ${behaviourId} of skill ${skillId} has no wording`);
    }
  };

  if (record.type === "focus") {
    record.focus.skills.forEach((s, i) => {
      checkSkill(["focus", "skills", i, "skillId"], s.skillId);
      s.behaviours.forEach((b, j) => checkBehaviour(["focus", "skills", i, "behaviours", j], s.skillId, b.behaviourId));
    });
    return;
  }

  const { scale: used, marks, flags, notes } = record.assessment;
  if (used.id !== scale.id || used.version !== scale.version) {
    report(
      ["assessment", "scale"],
      `the wording is for scale ${scale.id} version ${scale.version}, not ${used.id} version ${used.version}`,
    );
  }
  marks.forEach((m, i) => {
    checkSkill(["assessment", "marks", i, "skillId"], m.skillId);
    if (!scale.marks.some(({ id }) => id === m.markId)) {
      report(["assessment", "marks", i, "markId"], `mark ${m.markId} has no wording`);
    }
  });
  flags.forEach((f, i) => {
    checkSkill(["assessment", "flags", i, "skillId"], f.skillId);
    checkBehaviour(["assessment", "flags", i, "behaviourId"], f.skillId, f.behaviourId);
  });
  notes.forEach((n, i) => {
    if (n.skillId !== undefined) checkSkill(["assessment", "notes", i, "skillId"], n.skillId);
  });
}
