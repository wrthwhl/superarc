// What the app saves. The same records go into the browser's storage and into files.
import * as z from "zod/mini";
import { assessment, type Assessment } from "./assessment.ts";
import { focus, type Focus } from "./focus.ts";
import { parse, reportDuplicates, rule, type Report } from "./parse.ts";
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
    levels: z.array(z.strictObject({ id, name: z.string() })).check(z.minLength(1)),
  }),
  scale: z.strictObject({ id, version: z.int().check(z.gte(1)), marks: z.array(z.strictObject(mark.shape)).check(z.minLength(2)) }),
  /** Only the skills the record mentions, each with all its behaviours, because a mark judges them together. */
  skills: z.array(z.strictObject({ id, name: z.string(), behaviours: z.array(z.strictObject(behaviour.shape)) })),
});
type Wording = z.infer<typeof wording>;

/** Random, so records made in different browsers never share one by accident. */
const recordId = z.uuid();

/** Set when the record came in a hand-over, so from the other person. Absent on one's own. See isHidden. */
const received = z.optional(z.literal(true));

/** Set while someone is still marking. Absent once they have said that they are finished. */
const draft = z.optional(z.literal(true));

export const savedRecord = z
  .discriminatedUnion("type", [
    z.strictObject({ id: recordId, type: z.literal("assessment"), received, draft, assessment, wording }),
    z.strictObject({ id: recordId, type: z.literal("focus"), received, focus, wording }),
  ])
  .check(rule(checkReferences));

export type SavedRecord = z.infer<typeof savedRecord>;
export type AssessmentRecord = Extract<SavedRecord, { type: "assessment" }>;
export type FocusRecord = Extract<SavedRecord, { type: "focus" }>;

/** Checks data from storage. Throws an InvalidDataError that lists every problem. */
export function parseRecords(data: unknown): SavedRecord[] {
  return parse(z.array(savedRecord), data, "saved data");
}

/** Pass the profile the person was rated with, as localizeProfile returned it for the reader. Its present wording is saved along. */
export function assessmentRecord(id: string, assessment: Assessment, profile: Profile, draft?: "draft"): AssessmentRecord {
  const wording = wordingFor(skillsRated(assessment), profile);
  const record = { id, type: "assessment", ...(draft && { draft: true }), assessment, wording };
  return parse(savedRecord, record, "assessment to save") as AssessmentRecord;
}

/** Pass the profile the focus skills were chosen from, as localizeProfile returned it for the reader. Its present wording is saved along. */
export function focusRecord(id: string, focus: Focus, profile: Profile): FocusRecord {
  const record = { id, type: "focus", focus, wording: wordingFor(skillsInFocus(focus), profile) };
  return parse(savedRecord, record, "focus skills to save") as FocusRecord;
}

/** The words someone wrote, given by their position in the assessment. */
export interface Words {
  /** Positions in `behaviours`, for the comment on each */
  comments: ReadonlySet<number>;
  notes: ReadonlySet<number>;
}

/**
 * A copy of a record to hand over. Marks, flags and behaviours with a mark of their own always go along.
 * Of the written words, only the chosen ones do.
 * Wording that only a left-out note needed goes too, since it would give away what the note was about.
 */
export function withOnly({ received: _, ...record }: SavedRecord, words: Words): SavedRecord {
  if (record.type !== "assessment") return record;
  const assessment = {
    ...record.assessment,
    behaviours: record.assessment.behaviours.map(({ comment, ...b }, i) =>
      comment !== undefined && words.comments.has(i) ? { ...b, comment } : b,
    ),
    notes: record.assessment.notes.filter((_, i) => words.notes.has(i)),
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
  return new Set([...a.marks.map((m) => m.skillId), ...a.behaviours.map((b) => b.skillId), ...inNotes]);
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
function checkReferences(record: SavedRecord, report: Report): void {
  const { profile, scale, skills } = record.wording;
  const behaviourIds = new Map(skills.map((s) => [s.id, s.behaviours.map((b) => b.id)]));

  reportDuplicates(report, skills.map((s) => s.id), (i) => ["wording", "skills", i, "id"]);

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

  const { scale: used, marks, behaviours, notes } = record.assessment;
  if (used.id !== scale.id || used.version !== scale.version) {
    report(
      ["assessment", "scale"],
      `the wording is for scale ${scale.id} version ${scale.version}, not ${used.id} version ${used.version}`,
    );
  }
  const checkMark = (path: PropertyKey[], markId: string) => {
    if (!scale.marks.some(({ id }) => id === markId)) report(path, `mark ${markId} has no wording`);
  };
  marks.forEach((m, i) => {
    checkSkill(["assessment", "marks", i, "skillId"], m.skillId);
    checkMark(["assessment", "marks", i, "markId"], m.markId);
  });
  behaviours.forEach((b, i) => {
    checkSkill(["assessment", "behaviours", i, "skillId"], b.skillId);
    checkBehaviour(["assessment", "behaviours", i, "behaviourId"], b.skillId, b.behaviourId);
    if (b.markId !== undefined) checkMark(["assessment", "behaviours", i, "markId"], b.markId);
  });
  notes.forEach((n, i) => {
    if (n.skillId !== undefined) checkSkill(["assessment", "notes", i, "skillId"], n.skillId);
  });
}
