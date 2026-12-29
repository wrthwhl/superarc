// What the screens know about one review: whose it is, by which profile, and how far the two sides are.
import {
  behavioursAt,
  compareAssessments,
  isHidden,
  ownMark,
  sameReview,
  withOnly,
  type AssessmentRecord,
  type FocusRecord,
  type Pair,
  type Profile,
  type SavedRecord,
} from "../core/index.ts";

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

export interface ComparedSkill {
  id: string;
  name: string;
  shortName: string;
  /** Mark ids. A side that did not mark the skill has none. */
  chosen: { self: string | undefined; lead: string | undefined };
  /** Whether both chose the same mark. Also false when only one of them marked the skill */
  isSame: boolean;
  /** Whether a single behaviour has a mark of its own */
  differs: boolean;
  /** From the catalogue, if it still has the profile */
  summary: string | undefined;
  target: string | undefined;
}

/** Everything the two marked or wrote about, by skill. The largest differences come first, because they lead the conversation. */
export function comparedSkills({ self, lead }: Pair, profile: Profile | undefined): ComparedSkill[] {
  const marks = new Map(compareAssessments(self.assessment, lead.assessment, self.wording.scale).map((d) => [d.skillId, d]));
  const words = new Map([...lead.wording.skills, ...self.wording.skills].map((s) => [s.id, s.name]));
  const known = new Map((profile ? skillsOf(profile, self.assessment.levelId) : []).map((s) => [s.id, s]));
  const order = [...known.keys()].filter((id) => words.has(id));
  return [...order, ...[...words.keys()].filter((id) => !known.has(id))]
    .map((id) => {
      const mark = marks.get(id);
      const skill = known.get(id);
      const name = skill?.name ?? words.get(id)!;
      return {
        id,
        name,
        shortName: skill?.shortName ?? name,
        chosen: { self: mark?.self ?? undefined, lead: mark?.lead ?? undefined },
        isSame: mark?.difference === 0,
        differs: [self, lead].some(({ assessment: a }) => a.behaviours.some((b) => b.skillId === id && ownMark(a, b))),
        summary: skill?.summary,
        target: skill?.target,
        steps: Math.abs(mark?.difference ?? 0),
      };
    })
    .toSorted((a, b) => b.steps - a.steps || Number(b.differs) - Number(a.differs));
}

/** The focus skills that the two chose after comparing these assessments. If each saved their own, the later ones count. */
export function focusOf({ self, lead }: Pair, saved: SavedRecord[]): FocusRecord | undefined {
  const changed = (r: FocusRecord) => r.focus.changedAt ?? r.focus.date;
  return saved
    .filter(
      (r): r is FocusRecord =>
        r.type === "focus" && r.focus.assessments?.self === self.id && r.focus.assessments.lead === lead.id,
    )
    .toSorted((a, b) => changed(b).localeCompare(changed(a)))[0];
}

/**
 * What the other person takes home: both assessments and the focus skills. They have seen all of it during the
 * conversation. Only words that someone has in their own browser and did not hand over stay out of a file for their lead.
 */
export function resultOf({ self, lead }: Pair, focus: FocusRecord): { to: "self" | "lead"; records: SavedRecord[]; isComplete: boolean } {
  const to = lead.received && !self.received ? "lead" : "self";
  const sent = <T extends SavedRecord>({ received: _, ...record }: T) => record as T;
  const own = to === "lead" ? withOnly(self, { comments: new Set(), notes: new Set() }) : sent(self);
  const wrote = self.assessment.notes.length > 0 || self.assessment.behaviours.some((b) => b.comment);
  return { to, records: [own, sent(lead), sent(focus)], isComplete: to === "self" || !wrote };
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

/** "December", or "December 2026" once it is almost a year ago */
export function monthBefore(date: string, now: string): string {
  const isRecent = Date.parse(now) - Date.parse(date) < 330 * 24 * 60 * 60 * 1000;
  return isRecent ? monthOf(date).split(" ")[0]! : monthOf(date);
}

/** "12 January 2027", in the words of the page and not of the browser */
export function dayOf(date: string): string {
  return new Date(`${date}T12:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
export function count(n: number, noun: string): string {
  return `${words[n] ?? n} ${noun}${n === 1 ? "" : "s"}`;
}
export function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Where a browser keeps focus skills that are not saved yet. `id` is that of the person's own assessment. */
export const focusDraftKey = (id: string) => `superarc:focus:${id}`;
