import * as z from "zod/mini";
import { filledIn, parse, reportDuplicates, rule } from "./parse.ts";
import { id } from "./profile.ts";

/** What someone picked out about one behaviour. Most behaviours have none of this. */
const picked = z
  .strictObject({
    skillId: id,
    /** Points to the behaviour, whatever its text says today. Unique within the skill. */
    behaviourId: id,
    /** The behaviour's text as it read on the day, so this shows what the person judged. */
    behaviour: z.string().check(z.minLength(1)),
    /** Says that the behaviour matters. */
    flag: z.optional(z.enum(["strength", "focus"])),
    /** A mark of its own, for a behaviour that clearly differs from its skill. See ownMark. */
    markId: z.optional(id),
    comment: z.optional(filledIn()),
  })
  .check(rule((b, report) => {
    if (!b.flag && !b.markId) report([], "a behaviour needs a flag or a mark of its own");
  }));

export const assessment = z
  .strictObject({
    /** Identifies the person assessed, whoever filled it in. */
    person: filledIn(),
    by: z.enum(["self", "lead"]),
    /** The lead's name, whoever filled it in. */
    lead: z.optional(filledIn()),
    date: z.iso.date(),
    /**
     * The profile and level the person was rated at. The level decides which behaviours apply,
     * so the same mark can mean something else at another level.
     */
    profileId: id,
    levelId: id,
    /** The scale the marks belong to. Without it, a mark id means nothing once the scale changes. */
    scale: z.strictObject({ id, version: z.int().check(z.gte(1)) }),
    /** One mark per skill. A light assessment lists only some skills. */
    marks: z.array(z.strictObject({ skillId: id, markId: id })),
    behaviours: z._default(z.array(picked), []),
    notes: z._default(z.array(z.strictObject({ text: filledIn(), skillId: z.optional(id) })), []),
  })
  .check(
    rule((a, report) => {
      reportDuplicates(report, a.marks.map((m) => m.skillId), (i) => ["marks", i, "skillId"]);
      reportDuplicates(report, a.behaviours.map((b) => `${b.skillId}: ${b.behaviourId}`), (i) => ["behaviours", i]);
    }),
  );

export type Assessment = z.infer<typeof assessment>;
export type PickedBehaviour = z.infer<typeof picked>;

/**
 * Reads the parsed JSON of one assessment. Throws an InvalidDataError that lists every problem.
 * It needs no profile or scale, so an old assessment stays readable after either changes.
 */
export function parseAssessment(data: unknown): Assessment {
  return parse(assessment, data, "assessment");
}
