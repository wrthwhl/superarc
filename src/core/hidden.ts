import type { Assessment } from "./assessment.ts";
import type { SavedRecord } from "./record.ts";

/** How far apart the two assessments of one review may be dated. An older one must not reveal a new one. */
export const maxDaysApart = 30;

/**
 * Whether an assessment must stay hidden: it came from the other person, and this side has not marked yet.
 * That way neither influences the other. Show nothing of a hidden one but whose it is and which skills it marks,
 * because its flags and notes hint at the marks.
 *
 * It opens as a whole, once this side has marked every skill it marks. Opening skill by skill would show how
 * strict the other person is while skills are still left to mark.
 */
export function isHidden(record: SavedRecord, saved: SavedRecord[]): boolean {
  if (record.type !== "assessment" || !record.received) return false;
  return !saved.some((other) => other.type === "assessment" && answers(other.assessment, record.assessment));
}

function answers(own: Assessment, theirs: Assessment): boolean {
  const marked = new Set(own.marks.map((m) => m.skillId));
  return (
    own.by !== theirs.by &&
    own.person === theirs.person &&
    own.profileId === theirs.profileId &&
    own.levelId === theirs.levelId &&
    Math.abs(Date.parse(own.date) - Date.parse(theirs.date)) <= maxDaysApart * 24 * 60 * 60 * 1000 &&
    theirs.marks.every((m) => marked.has(m.skillId))
  );
}
