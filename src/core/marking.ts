// Everything that can happen to an assessment while someone is marking. Each function returns a changed copy.
import type { Assessment, PickedBehaviour } from "./assessment.ts";
import type { Behaviour } from "./profile.ts";

export function markOf(a: Assessment, skillId: string): string | undefined {
  return a.marks.find((m) => m.skillId === skillId)?.markId;
}

/** Without a mark, the skill becomes unmarked again. What was written or picked out stays. */
export function setMark(a: Assessment, skillId: string, markId: string | undefined): Assessment {
  return { ...a, marks: replace(a.marks, (m) => m.skillId === skillId, markId === undefined ? undefined : { skillId, markId }) };
}

/** A skill has one note. */
export function noteOf(a: Assessment, skillId: string): string {
  return a.notes.find((n) => n.skillId === skillId)?.text ?? "";
}

export function setNote(a: Assessment, skillId: string, text: string): Assessment {
  return { ...a, notes: replace(a.notes, (n) => n.skillId === skillId, text.trim() ? { text, skillId } : undefined) };
}

export function pickedOf(a: Assessment, skillId: string, behaviourId: string): PickedBehaviour | undefined {
  return a.behaviours.find((b) => b.skillId === skillId && b.behaviourId === behaviourId);
}

/** Once a behaviour has neither a flag nor a mark of its own, its comment goes too. */
export function pick(
  a: Assessment,
  skillId: string,
  { id: behaviourId, text: behaviour }: Behaviour,
  change: Partial<Pick<PickedBehaviour, "flag" | "markId" | "comment">>,
): Assessment {
  const { flag, markId, comment } = { ...pickedOf(a, skillId, behaviourId), ...change };
  const next: PickedBehaviour = {
    skillId,
    behaviourId,
    behaviour,
    ...(flag && { flag }),
    ...(markId && { markId }),
    ...(comment?.trim() && { comment }),
  };
  const same = (b: PickedBehaviour) => b.skillId === skillId && b.behaviourId === behaviourId;
  return { ...a, behaviours: replace(a.behaviours, same, flag || markId ? next : undefined) };
}

/**
 * The mark of a single behaviour, when it differs from the mark of its skill. A mark like the skill's is no
 * difference, so it rests until the two differ again. It never counts towards the skill's mark.
 */
export function ownMark(a: Assessment, { skillId, markId }: PickedBehaviour): string | undefined {
  const mark = markOf(a, skillId);
  return mark !== undefined && markId !== mark ? markId : undefined;
}

/** The assessment as it is saved once someone says that they are finished: without marks that rest. */
export function finish(a: Assessment, date: string): Assessment {
  const behaviours = a.behaviours.flatMap((b) => {
    const { markId: _, ...rest } = b;
    if (ownMark(a, b)) return b;
    return b.flag ? rest : [];
  });
  return { ...a, date, behaviours };
}

/** Puts `next` where the old one was, or at the end. Without `next`, takes the old one out. */
function replace<T>(list: T[], isOld: (item: T) => boolean, next: T | undefined): T[] {
  const at = list.findIndex(isOld);
  if (at < 0) return next === undefined ? list : [...list, next];
  return next === undefined ? list.toSpliced(at, 1) : list.with(at, next);
}
