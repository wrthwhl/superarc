// The profile as rendered from the Pkl catalogue with `pkl eval -f json`.
// Pkl stays the source. These checks guard the core against a wrong or outdated file.
import * as z from "zod/mini";
import { parse, reportDuplicates, rule } from "./parse.ts";

export const id = z.string().check(z.regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, "must be a lower-case id such as code-review"));

export const mark = z.object({ id, name: z.string(), meaning: z.string() });

/** Other wordings of a text for a language ("de") or a language and region ("en-GB"). See localizeProfile. */
const byLocale = z.record(
  z.string().check(z.regex(/^[a-z]{2,3}(-[A-Z]{2})?$/)),
  z.string().check(z.regex(/\S/, "must not be blank")),
);

const scale = z
  .object({ id, version: z.int().check(z.gte(1)), marks: z.array(mark).check(z.minLength(2)) })
  .check(rule((s, report) => reportDuplicates(report, s.marks.map((m) => m.id), (i) => ["marks", i, "id"])));

export const behaviour = z.object({
  /** Permanent, and unique within its skill. The text may be reworded, the id stays. */
  id,
  text: z.string().check(z.minLength(10)),
  /** Level id from which the behaviour applies. Missing means all levels. */
  fromLevel: z.optional(id),
});

const skill = z
  .object({
    id,
    name: z.string(),
    /** For narrow places such as a button. Missing when the name itself is short enough. */
    shortName: z.optional(z.string()),
    summary: z.string(),
    domain: z.object({ id, name: z.string() }),
    /** Skills worth having first. The profile may not include them, so each comes with its name. */
    buildsOn: z.array(z.object({ id, name: z.string() })),
    behaviours: z.array(behaviour).check(z.minLength(2)),
    sources: z.array(z.object({ name: z.string(), url: z.url({ protocol: /^https$/ }), licence: z.string() })).check(z.minLength(1)),
  })
  .check(rule((s, report) => reportDuplicates(report, s.behaviours.map((b) => b.id), (i) => ["behaviours", i, "id"])));

const requirement = z.object({
  skill,
  /** Level id to mark id. An expectation, never a limit on the rating. */
  targets: z.record(z.string(), z.string()),
});

const profile = z
  .object({
    id,
    name: z.string(),
    note: z.optional(z.string()),
    scale,
    /** In order, lowest first. */
    levels: z.array(z.object({ id, name: z.string(), nameByLocale: z.optional(byLocale) })).check(z.minLength(1)),
    requirements: z.array(requirement).check(z.minLength(1)),
  })
  .check(
    rule((p, report) => {
      const levelIds = p.levels.map((l) => l.id);
      const markIds = p.scale.marks.map((m) => m.id);

      reportDuplicates(report, levelIds, (i) => ["levels", i, "id"]);
      reportDuplicates(report, p.requirements.map((r) => r.skill.id), (i) => ["requirements", i, "skill", "id"]);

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
    }),
  );

const catalogueFile = z.object({ profile });

export type Scale = z.infer<typeof scale>;
export type Profile = z.infer<typeof profile>;
export type Skill = z.infer<typeof skill>;
export type Behaviour = z.infer<typeof behaviour>;

/** The behaviours that apply at a level. A mark is measured against these. */
export function behavioursAt(profile: Profile, skill: Skill, levelId: string): Behaviour[] {
  const order = profile.levels.map((l) => l.id);
  return skill.behaviours.filter((b) => b.fromLevel === undefined || order.indexOf(b.fromLevel) <= order.indexOf(levelId));
}

/** Reads the parsed JSON of one profile file. Throws an InvalidDataError that lists every problem. */
export function parseProfile(data: unknown): Profile {
  return parse(catalogueFile, data, "profile file").profile;
}
