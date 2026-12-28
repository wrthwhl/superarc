// Both functions look at one person only. Nothing here ranks people or compares two of them.
import type { Assessment } from "./assessment.ts";
import type { Profile, Scale } from "./profile.ts";

export interface SkillDifference {
  skillId: string;
  /** Mark ids. Null when that side did not rate the skill. */
  self: string | null;
  lead: string | null;
  /** Steps on the scale from the self mark to the lead mark. Above 0, the lead rated higher. Null unless both rated. */
  difference: number | null;
}

/**
 * Compares a person's own assessment with their lead's, for every skill either of them rated.
 * Pass the scale version the two were rated on, which may be older than the current one.
 */
export function compareAssessments(self: Assessment, lead: Assessment, scale: Scale): SkillDifference[] {
  if (self.by !== "self" || lead.by !== "lead") {
    throw new Error("Expected a self assessment and a lead assessment, in that order");
  }
  if (self.person !== lead.person) throw new Error("The two assessments are about different people");
  if (self.profileId !== lead.profileId || self.levelId !== lead.levelId) {
    throw new Error("The two assessments were made for different profiles or levels");
  }

  const selfMarks = positions(self, scale);
  const leadMarks = positions(lead, scale);
  return [...new Set([...selfMarks.keys(), ...leadMarks.keys()])].map((skillId) => {
    const s = selfMarks.get(skillId);
    const l = leadMarks.get(skillId);
    return {
      skillId,
      self: s?.markId ?? null,
      lead: l?.markId ?? null,
      difference: s && l ? l.position - s.position : null,
    };
  });
}

export interface TargetGap {
  skillId: string;
  /** Mark id. Null when the assessment did not rate the skill. */
  mark: string | null;
  target: string;
  /** Steps on the scale from the mark to the target. 0 is on target, below 0 is beyond it. Null when not rated. */
  gap: number | null;
}

/**
 * The gap to target for each skill the profile requires at a level, in the profile's order.
 * The level may differ from the one the person was rated at, for example to look at the next one.
 * Ratings above the target are kept as they are. Rated skills the profile does not require are left out.
 */
export function gapToTarget(assessment: Assessment, profile: Profile, levelId: string): TargetGap[] {
  if (!profile.levels.some((l) => l.id === levelId)) throw new Error(`Profile ${profile.id} has no level ${levelId}`);

  const marks = positions(assessment, profile.scale);
  return profile.requirements.map(({ skill, targets }) => {
    const target = targets[levelId]!; // parseProfile guarantees one per level
    const rated = marks.get(skill.id);
    return {
      skillId: skill.id,
      mark: rated?.markId ?? null,
      target,
      gap: rated ? positionOf(target, profile.scale) - rated.position : null,
    };
  });
}

function positions(assessment: Assessment, scale: Scale): Map<string, { markId: string; position: number }> {
  const used = assessment.scale;
  if (used.id !== scale.id || used.version !== scale.version) {
    throw new Error(
      `The assessment of ${assessment.date} uses scale ${used.id} version ${used.version}, not ${scale.id} version ${scale.version}`,
    );
  }
  return new Map(
    assessment.marks.map(({ skillId, markId }) => [skillId, { markId, position: positionOf(markId, scale) }]),
  );
}

function positionOf(markId: string, scale: Scale): number {
  const position = scale.marks.findIndex((m) => m.id === markId);
  if (position < 0) throw new Error(`${markId} is not a mark of scale ${scale.id} version ${scale.version}`);
  return position;
}
