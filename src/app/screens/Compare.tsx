import { startTransition, useState } from "react";
import {
  earlierPairs,
  markOf,
  noteOf,
  ownMark,
  type AssessmentRecord,
  type Pair,
  type PickedBehaviour,
  type Profile,
} from "../../core/index.ts";
import { CompareCurve, type BothMarks } from "../design/CompareCurve.tsx";
import { MarkBadge, PersonBadge, SkillButtons, Stage } from "../design/components.tsx";
import { FlagIcon, MarkIcon } from "../design/icons.tsx";
import { hasLook } from "../design/looks.ts";
import { Paper, Words } from "../design/transitions.tsx";
import { capital, comparedSkills, focusOf, monthBefore, namesOf, type ComparedSkill } from "../review.ts";
import type { Go } from "../routes.ts";
import type { Records } from "../useRecords.ts";
import { OverTime } from "./OverTime.tsx";
import { MainButton } from "./parts.tsx";

const sides = ["self", "lead"] as const;

/**
 * Both views of one skill side by side, for the two to look at together. Earlier marks, notes and flags show only here,
 * and not while someone is marking, where they could steer the new mark.
 */
export function Compare(props: {
  pair: Pair;
  skillId: string | undefined;
  profile: Profile | undefined;
  records: Records;
  go: Go;
  /** The address of the review, one of the two assessments */
  id: string;
  /** Whether both views have just opened */
  opening: boolean;
}) {
  const { pair, profile, records, go, id, opening } = props;
  const saved = records.all ?? [];
  const { assessment, wording } = pair.self;
  const { marks } = wording.scale;
  const names = namesOf({ person: assessment.person, lead: pair.lead.assessment.lead ?? assessment.lead });
  const skills = comparedSkills(pair, profile);
  const skill = skills.find((s) => s.id === props.skillId) ?? skills[0]!;
  const focus = focusOf(pair, saved);
  const levelName = (profile ?? wording.profile).levels.find((l) => l.id === assessment.levelId)!.name;
  /** Stays open while the two go from skill to skill */
  const [isUnfolded, setUnfolded] = useState(false);

  const earlier = earlierPairs(pair, saved).filter((p) => sides.some((side) => markOf(p[side].assessment, skill.id)));
  const last = earlier[0];
  const lastMonth = last && monthBefore(last.self.assessment.date, assessment.date);
  const chosenIn = (p: Pair): BothMarks => ({ self: markOf(p.self.assessment, skill.id), lead: markOf(p.lead.assessment, skill.id) });

  return (
    <div className="compare">
      <SkillButtons
        value={skill.id}
        onChange={(skillId) => go({ page: "compare", id, skillId }, { still: true })}
        skills={skills.map((s) => ({
          id: s.id,
          name: s.shortName,
          marks: [...new Set(sides.flatMap((side) => s.chosen[side] ?? []))].map((id) => marks.find((m) => m.id === id)!),
          weight: !s.isSame || s.differs,
          says: relationOf(s).toLowerCase(),
          differs: s.differs,
        }))}
      />
      <div className="sheets sheets-tall">
        <Paper name="stage">
          <Stage mark={skill.isSame ? skill.chosen.self : undefined} label={skill.name}>
            <Words name="stage" key="compare">
              <div className="stage-words">
                <div>
                  <div className="stage-top">
                    <p className="label">
                      {names.self} and {names.lead}
                      {earlier.length > 0 && <span className="wide-only"> · The last few times</span>}
                    </p>
                    <span className="relation" data-same={skill.isSame || undefined}>
                      {relationOf(skill)}
                    </span>
                  </div>
                  <h1 className="title" tabIndex={-1}>
                    {skill.name}
                  </h1>
                  <p className="summary">{skill.summary}</p>
                </div>
                <CompareCurve
                  marks={marks}
                  chosen={skill.chosen}
                  names={names}
                  target={skill.target ? { markId: skill.target, levelName } : undefined}
                  before={last && { chosen: chosenIn(last), label: lastMonth!.slice(0, 3) }}
                  opening={opening}
                />
                {earlier.length > 0 && (
                  <OverTime
                    skill={skill}
                    pair={pair}
                    earlier={earlier}
                    saved={saved}
                    levelName={levelName}
                    isOpen={isUnfolded}
                    onToggle={setUnfolded}
                  />
                )}
              </div>
            </Words>
          </Stage>
        </Paper>
        <Paper name="side">
          <div className="voices">
            {sides.map((side) => (
              <Voice
                key={side}
                record={pair[side]}
                name={names[side]}
                skill={skill}
                last={last && { pair: last, month: lastMonth! }}
              />
            ))}
          </div>
        </Paper>
      </div>
      {(focus || profile) && (
        <div className="compare-next">
          <MainButton onClick={() => startTransition(() => go(focus ? { page: "start", id: focus.id } : { page: "focus", id }))}>
            {focus ? "See the focus skills" : "Choose focus skills"}
          </MainButton>
        </div>
      )}
    </div>
  );
}

function relationOf({ isSame, chosen }: ComparedSkill): string {
  return isSame ? "Same view" : chosen.self && chosen.lead ? "Different views" : "One mark only";
}

/** What one person chose and wrote */
function Voice(props: {
  record: AssessmentRecord;
  name: string;
  skill: ComparedSkill;
  last: { pair: Pair; month: string } | undefined;
}) {
  const { record, name, skill, last } = props;
  const { assessment, wording } = record;
  const { by } = assessment;
  const markName = (id: string) => wording.scale.marks.find((m) => m.id === id)!.name;
  const mark = markOf(assessment, skill.id);
  const before = last && markOf(last.pair[by].assessment, skill.id);
  const note = noteOf(assessment, skill.id);
  const general = assessment.notes.filter((n) => !n.skillId);
  /** Whether one of the two picked out the same behaviour in the same way last time */
  const cameUpBefore = (b: PickedBehaviour) =>
    last &&
    b.flag &&
    sides.some((side) =>
      last.pair[side].assessment.behaviours.some(
        (old) => old.skillId === b.skillId && old.behaviourId === b.behaviourId && old.flag === b.flag,
      ),
    );

  return (
    <section className="voice" data-chose={mark} aria-label={name}>
      <header>
        <div className="who">
          <PersonBadge name={name} by={by} />
          <p className="label">{name}</p>
        </div>
        {mark && hasLook(mark) && <MarkBadge id={mark} size={26} />}
      </header>
      <h2>{mark ? markName(mark) : "Not marked"}</h2>
      {before && (
        <p className="voice-before">
          {hasLook(before) && <MarkIcon id={before} size={18} />}
          {before === mark ? `The same as in ${last!.month}` : `${markName(before)} in ${last!.month}`}
        </p>
      )}
      {note ? <q>{note}</q> : <p className="voice-none">No note.</p>}
      {assessment.behaviours
        .filter((b) => b.skillId === skill.id)
        .map((b) => {
          const own = ownMark(assessment, b);
          return (
            (b.flag || own) && (
              <div key={b.behaviourId} className="picked" data-differs={own && ""}>
                {b.flag && (
                  <p className="label">
                    <FlagIcon kind={b.flag} size={14} />
                    {capital(b.flag)}
                    {cameUpBefore(b) && <small>· also in {last!.month}</small>}
                  </p>
                )}
                {own && hasLook(own) && <MarkBadge id={own} size={19} />}
                <p>{b.behaviour}</p>
                {own && <strong>{markName(own)}</strong>}
                {b.comment && <q>{b.comment}</q>}
              </div>
            )
          );
        })}
      {/* Only files from elsewhere have notes that belong to no skill. */}
      {general.map(({ text }, i) => (
        <div key={i} className="picked">
          <p className="label">On no single skill</p>
          <q>{text}</q>
        </div>
      ))}
    </section>
  );
}

