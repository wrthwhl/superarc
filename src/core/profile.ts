// The profile as rendered from the Pkl catalogue with `pkl eval -f json`.
// Pkl stays the source. These checks guard the core against a wrong or outdated file.
import { z } from "zod";
import { parse, reportDuplicates } from "./parse.ts";

export const id = z.string().regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, "must be a lower-case id such as code-review");

export const mark = z.object({ id, name: z.string(), meaning: z.string() });

/** Other wordings of a text for a language ("de") or a language and region ("en-GB"). See localizeProfile. */
const byLocale = z.record(
  z.string().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/),
  z.string().regex(/\S/, "must not be blank"),
);

const scale = z
  .object({ id, version: z.int().min(1), marks: z.array(mark).min(2) })
  .superRefine((s, ctx) => reportDuplicates(ctx, s.marks.map((m) => m.id), (i) => ["marks", i, "id"]));

export const behaviour = z.object({
  /** Permanent, and unique within its skill. The text may be reworded, the id stays. */
  id,
  text: z.string().min(10),
  /** Level id from which the behaviour applies. Missing means all levels. */
  fromLevel: id.optional(),
});

const skill = z
  .object({
    id,
    name: z.string(),
    summary: z.string(),
    domain: z.object({ id, name: z.string() }),
    /** Skills worth having first. The profile may not include them, so each comes with its name. */
    buildsOn: z.array(z.object({ id, name: z.string() })),
    behaviours: z.array(behaviour).min(2),
    sources: z.array(z.object({ name: z.string(), url: z.url({ protocol: /^https$/ }), licence: z.string() })).min(1),
  })
  .superRefine((s, ctx) => reportDuplicates(ctx, s.behaviours.map((b) => b.id), (i) => ["behaviours", i, "id"]));

const requirement = z.object({
  skill,
  /** Level id to mark id. An expectation, never a limit on the rating. */
  targets: z.record(z.string(), z.string()),
});

const profile = z
  .object({
    id,
    name: z.string(),
    note: z.string().optional(),
    scale,
    /** In order, lowest first. */
    levels: z.array(z.object({ id, name: z.string(), nameByLocale: byLocale.optional() })).min(1),
    requirements: z.array(requirement).min(1),
  })
  .superRefine((p, ctx) => {
    const levelIds = p.levels.map((l) => l.id);
    const markIds = p.scale.marks.map((m) => m.id);
    const report = (path: PropertyKey[], message: string) => ctx.addIssue({ code: "custom", path, message });

    reportDuplicates(ctx, levelIds, (i) => ["levels", i, "id"]);
    reportDuplicates(ctx, p.requirements.map((r) => r.skill.id), (i) => ["requirements", i, "skill", "id"]);

    p.requirements.forEach((r, i) => {
      const targets = new Map(Object.entries(r.targets));
      for (const level of levelIds) {
        if (!targets.has(level)) report(["requirements", i, "targets"], `${r.skill.id} has no target for level ${level}`);
      }
      for (const [level, target] of targets) {
        const path = ["requirements", i, "targets", level];
        if (!levelIds.includes(level)) report(path, `${r.skill.id} has a target for unknown level ${level}`);
        if (!markIds.includes(target)) report(path, `${r.skill.id} targets ${target}, which is not a mark of scale ${p.scale.id}`);
      }
      r.skill.behaviours.forEach((b, j) => {
        if (b.fromLevel !== undefined && !levelIds.includes(b.fromLevel)) {
          report(["requirements", i, "skill", "behaviours", j, "fromLevel"], `${r.skill.id} has a behaviour from unknown level ${b.fromLevel}`);
        }
      });
    });
  });

const catalogueFile = z.object({ profile });

export type Scale = z.infer<typeof scale>;
export type Profile = z.infer<typeof profile>;

/** Reads the parsed JSON of one profile file. Throws an InvalidDataError that lists every problem. */
export function parseProfile(data: unknown): Profile {
  return parse(catalogueFile, data, "profile file").profile;
}
