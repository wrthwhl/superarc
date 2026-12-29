// What the screens know about one review: whose it is, by which profile, and how far the two sides are.
import { behavioursAt, isHidden, sameReview, type AssessmentRecord, type Profile, type SavedRecord } from "../core/index.ts";

/** The catalogue's profile for a review. Undefined if the catalogue no longer has that profile, level or scale. */
export function profileFor(
  profiles: Profile[],
  { profileId, levelId, scale }: { profileId: string; levelId: string; scale?: { id: string; version: number } },
): Profile | undefined {
  return profiles.find(
    (p) =>
      p.id === profileId &&
      p.levels.some((l) => l.id === levelId) &&
      (!scale || (scale.id === p.scale.id && scale.version === p.scale.version)),
  );
}

/** The skills to mark: what a mark is measured against, and what the level expects. */
export function skillsOf(profile: Profile, levelId: string) {
  return profile.requirements.map(({ skill, targets }) => ({
    ...skill,
    // The one place that decides what a mark is measured against: the behaviours at the person's level today.
    behaviours: behavioursAt(profile, skill, levelId),
    target: targets[levelId]!,
  }));
}

export function newAssessment(
  about: { person: string; lead: string | undefined; levelId: string },
  by: "self" | "lead",
  profile: Profile,
  date: string,
): AssessmentRecord["assessment"] {
  const { person, lead, levelId } = about;
  const { id, version } = profile.scale;
  return {
    person,
    by,
    ...(lead && { lead }),
    date,
    profileId: profile.id,
    levelId,
    scale: { id, version },
    marks: [],
    behaviours: [],
    notes: [],
  };
}

/** The two people of a review, by side. Files from before the lead's name was saved do not have it. */
export function namesOf({ person, lead }: { person: string; lead?: string | undefined }): { self: string; lead: string } {
  return { self: person, lead: lead ?? "the lead" };
}

export const otherOf = { self: "lead", lead: "self" } as const;

/** One line in the list: one's own assessment, or a received one that has no counterpart here yet. */
export function reviewsOf(saved: SavedRecord[]): AssessmentRecord[] {
  const assessments = saved.filter((r): r is AssessmentRecord => r.type === "assessment");
  return assessments
    .filter((r) => !r.received || !assessments.some((own) => !own.received && sameReview(own.assessment, r.assessment)))
    .toSorted((a, b) => b.assessment.date.localeCompare(a.assessment.date));
}

/**
 * The other person's unfinished assessment in the same browser, if there is one. Until that is finished, this one must
 * not be opened. For a received assessment, isHidden says so.
 */
export function waitsFor(record: AssessmentRecord, saved: SavedRecord[]): AssessmentRecord | undefined {
  if (record.draft || isHidden(record, saved)) return undefined;
  return saved.find((r): r is AssessmentRecord => r.type === "assessment" && r.draft === true && sameReview(r.assessment, record.assessment));
}

/** The day where the person is, not in UTC. */
export function today(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** "December 2026" */
export function monthOf(date: string): string {
  return new Date(`${date}T12:00`).toLocaleDateString("en", { month: "long", year: "numeric" });
}

const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
export function count(n: number, noun: string): string {
  return `${words[n] ?? n} ${noun}${n === 1 ? "" : "s"}`;
}
export function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
