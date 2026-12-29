import * as z from "zod/mini";
import { filledIn, reportDuplicates, rule } from "./parse.ts";
import { id } from "./profile.ts";

const focusSkill = z
  .strictObject({
    skillId: id,
    /** What to work on. As in a flag, the text is the behaviour's as it read on the day. */
    behaviours: z.array(z.strictObject({ behaviourId: id, behaviour: z.string().check(z.minLength(1)) })).check(z.minLength(1)),
    firstStep: filledIn(),
  })
  .check(
    rule((s, report) =>
      reportDuplicates(report, s.behaviours.map((b) => b.behaviourId), (i) => ["behaviours", i, "behaviourId"]),
    ),
  );

/** The one to three skills a person works on until their next assessment. */
export const focus = z
  .strictObject({
    person: filledIn(),
    date: z.iso.date(),
    profileId: id,
    levelId: id,
    skills: z.array(focusSkill).check(z.minLength(1), z.maxLength(3)),
  })
  .check(rule((f, report) => reportDuplicates(report, f.skills.map((s) => s.skillId), (i) => ["skills", i, "skillId"])));

export type Focus = z.infer<typeof focus>;
