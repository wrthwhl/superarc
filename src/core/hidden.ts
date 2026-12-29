import type { Assessment } from "./assessment.ts";
import type { AssessmentRecord, SavedRecord } from "./record.ts";

/** How far apart the two assessments of one review may be dated. An older one must not reveal a new one. */
export const maxDaysApart = 30;
const day = 24 * 60 * 60 * 1000;

/**
 * Whether an assessment must stay hidden: it came from the other person, and this side has not finished yet.
 * That way neither influences the other. Show nothing of a hidden one but whose it is and which skills it marks,
 * because everything else in it hints at the marks.
 *
 * It opens as a whole, once this side has marked every skill it marks and has said that it is finished. Opening skill
 * by skill would show how strict the other person is while skills are still left to mark.
 */
export function isHidden(record: SavedRecord, saved: SavedRecord[]): boolean {
  if (record.type !== "assessment" || !record.received) return false;
  return !saved.some((other) => other.type === "assessment" && !other.draft && answers(other.assessment, record.assessment));
}

/** The other side's finished assessment from the same review, if it is here. It may still be hidden. */
export function otherSide(record: AssessmentRecord, saved: SavedRecord[]): AssessmentRecord | undefined {
  return saved.find(
    (other): other is AssessmentRecord =>
      other.type === "assessment" && !other.draft && sameReview(record.assessment, other.assessment),
  );
}

/** Whether both sides are finished, so that both assessments are open and stay as they are. */
export function areBothOpen(record: AssessmentRecord, saved: SavedRecord[]): boolean {
  const other = otherSide(record, saved);
  return other !== undefined && !record.draft && !isHidden(other, saved) && !isHidden(record, saved);
}

/** Whether the two are the two sides of one review. */
export function sameReview(a: Assessment, b: Assessment): boolean {
  return (
    a.by !== b.by &&
    a.person === b.person &&
    a.profileId === b.profileId &&
    a.levelId === b.levelId &&
    Math.abs(Date.parse(a.date) - Date.parse(b.date)) <= maxDaysApart * day
  );
}

/** Today, or the last day that still belongs to the same review as `other`, when that one waited here for longer. */
export function reviewDay(other: Assessment | undefined, today: string): string {
  if (!other) return today;
  const last = new Date(Date.parse(other.date) + maxDaysApart * day).toISOString().slice(0, 10);
  return today < last ? today : last;
}

function answers(own: Assessment, theirs: Assessment): boolean {
  const marked = new Set(own.marks.map((m) => m.skillId));
  return sameReview(own, theirs) && theirs.marks.every((m) => marked.has(m.skillId));
}
