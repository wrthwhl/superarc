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
    /** The records of the two assessments that were compared before. Either may be gone by now. */
    assessments: z.optional(z.strictObject({ self: z.uuid(), lead: z.uuid() })),
    date: z.iso.date(),
    profileId: id,
    levelId: id,
    skills: z.array(focusSkill).check(z.minLength(1), z.maxLength(3)),
    /** When the two go on talking, if there was no time for every skill with different marks. */
    followUp: z.optional(z.iso.date()),
    /** The last change. Whoever got an earlier version in a file can take over the later one. */
    changedAt: z.optional(z.iso.datetime()),
  })
  .check(
    rule((f, report) => {
      reportDuplicates(report, f.skills.map((s) => s.skillId), (i) => ["skills", i, "skillId"]);
      if (f.followUp && f.followUp < f.date) report(["followUp"], "the follow-up is before the conversation");
    }),
  );

export type Focus = z.infer<typeof focus>;
