import { z } from "zod";
import { parse, reportDuplicates } from "./parse.ts";
import { id } from "./profile.ts";

const flag = z.strictObject({
  skillId: id,
  /** Points to the behaviour, whatever its text says today. Unique within the skill. */
  behaviourId: id,
  /** The behaviour's text as it read on the day, so the flag shows what the person judged. */
  behaviour: z.string().min(1),
  kind: z.enum(["strength", "focus"]),
});

export const assessment = z
  .strictObject({
    /** Identifies the person assessed, whoever filled it in. */
    person: z.string().trim().min(1),
    by: z.enum(["self", "lead"]),
    date: z.iso.date(),
    /**
     * The profile and level the person was rated at. The level decides which behaviours apply,
     * so the same mark can mean something else at another level.
     */
    profileId: id,
    levelId: id,
    /** The scale the marks belong to. Without it, a mark id means nothing once the scale changes. */
    scale: z.strictObject({ id, version: z.int().min(1) }),
    /** One mark per skill. A light assessment lists only some skills. */
    marks: z.array(z.strictObject({ skillId: id, markId: id })),
    flags: z.array(flag).default([]),
    notes: z.array(z.strictObject({ text: z.string().trim().min(1), skillId: id.optional() })).default([]),
  })
  .superRefine((a, ctx) => {
    reportDuplicates(ctx, a.marks.map((m) => m.skillId), (i) => ["marks", i, "skillId"]);
    reportDuplicates(ctx, a.flags.map((f) => `${f.skillId}: ${f.behaviourId}`), (i) => ["flags", i]);
  });

export type Assessment = z.infer<typeof assessment>;

/**
 * Reads the parsed JSON of one assessment. Throws an InvalidDataError that lists every problem.
 * It needs no profile or scale, so an old assessment stays readable after either changes.
 */
export function parseAssessment(data: unknown): Assessment {
  return parse(assessment, data, "assessment");
}
