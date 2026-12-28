import { z } from "zod";
import { reportDuplicates } from "./parse.ts";
import { id } from "./profile.ts";

const focusSkill = z
  .strictObject({
    skillId: id,
    /** What to work on. As in a flag, the text is the behaviour's as it read on the day. */
    behaviours: z.array(z.strictObject({ behaviourId: id, behaviour: z.string().min(1) })).min(1),
    firstStep: z.string().trim().min(1),
  })
  .superRefine((s, ctx) =>
    reportDuplicates(ctx, s.behaviours.map((b) => b.behaviourId), (i) => ["behaviours", i, "behaviourId"]),
  );

/** The one to three skills a person works on until their next assessment. */
export const focus = z
  .strictObject({
    person: z.string().trim().min(1),
    date: z.iso.date(),
    profileId: id,
    levelId: id,
    skills: z.array(focusSkill).min(1).max(3),
  })
  .superRefine((f, ctx) => reportDuplicates(ctx, f.skills.map((s) => s.skillId), (i) => ["skills", i, "skillId"]));

export type Focus = z.infer<typeof focus>;
