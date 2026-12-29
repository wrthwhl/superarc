import { addTransitionType, startTransition, useRef, useState } from "react";
import {
  areBothOpen,
  assessmentRecord,
  finish,
  markOf,
  noteOf,
  otherSide,
  ownMark,
  pick,
  pickedOf,
  reviewDay,
  setMark,
  setNote,
  type AssessmentRecord,
  type Profile,
} from "../../core/index.ts";
import { BehaviourList } from "../design/BehaviourList.tsx";
import { PersonBadge, SkillButtons, Stage } from "../design/components.tsx";
import { MarkControl } from "../design/MarkControl.tsx";
import { Paper, Travels, Words } from "../design/transitions.tsx";
import { capital, count, namesOf, skillsOf, today } from "../review.ts";
import type { Go } from "../routes.ts";
import type { Records } from "../useRecords.ts";
import { MainButton, Side } from "./parts.tsx";

/**
 * Marks one skill after the other. It shows only what this person has chosen now: no earlier marks or comments, nothing
 * of the other side, and the target only once a mark is chosen.
 */
export function Mark(props: { record: AssessmentRecord; skillId: string; profile: Profile; records: Records; go: Go }) {
  const { record, profile, records, go } = props;
  const { assessment } = record;
  const { by, levelId } = assessment;
  const names = namesOf(assessment);
  const skills = skillsOf(profile, levelId);
  const index = Math.max(0, skills.findIndex((s) => s.id === props.skillId));
  const skill = skills[index]!;
  const mark = markOf(assessment, skill.id);
  const open = skills.filter((s) => !markOf(assessment, s.id)).length;
  const isLast = index === skills.length - 1;
  const dialog = useRef<HTMLDialogElement>(null);
  /** The mark whose control should take the focus, after "Clear mark" is gone */
  const [cleared, setCleared] = useState(0);

  const change = (next: AssessmentRecord["assessment"]) => records.keep({ ...record, assessment: next }, profile);
  const show = (skillId: string, how?: "still") => go({ page: "mark", id: record.id, skillId }, { still: how === "still" });
  const step = (by: number) =>
    startTransition(() => {
      addTransitionType("same-layout");
      show(skills[index + by]!.id);
    });

  /** Finishing opens the other side's assessment if it is here. After that, both stay as they are. */
  const saved = records.all ?? [];
  const finished = (): AssessmentRecord => {
    // Someone may mark for weeks. The two must still belong to the same review afterwards.
    const date = reviewDay(otherSide(record, saved)?.assessment, today());
    return assessmentRecord(record.id, finish(assessment, date), profile);
  };
  const end = () => {
    startTransition(() => {
      records.keep(finished(), profile);
      go({ page: "finished", id: record.id, now: true });
    });
  };
  const askOrEnd = () => {
    const mine = finished();
    const opensBoth = areBothOpen(mine, saved.map((r) => (r.id === mine.id ? mine : r)));
    if (opensBoth) dialog.current!.showModal();
    else end();
  };

  return (
    <>
      <SkillButtons
        value={skill.id}
        onChange={(id) => show(id, "still")}
        skills={skills.map((s) => {
          const marks = profile.scale.marks.filter((m) => m.id === markOf(assessment, s.id));
          return {
            id: s.id,
            name: s.shortName ?? s.name,
            marks,
            weight: marks.length > 0,
            says: marks[0]?.name ?? "not marked yet",
            differs: assessment.behaviours.some((b) => b.skillId === s.id && ownMark(assessment, b)),
          };
        })}
      />
      <div className="sheets sheets-tall">
        <Paper name="stage">
          <Stage mark={mark} label={skill.name}>
            <Words name="stage" key={skill.id}>
              <div className="stage-words">
                <div>
                  <div className="stage-top">
                    <div className="who">
                      <PersonBadge name={names[by]} by={by} />
                      <p className="label">
                        {by === "self" ? (
                          <Travels name="person">
                            <span>{names.self}</span>
                          </Travels>
                        ) : (
                          `${names.lead} about ${names.self}`
                        )}
                        <span className="wide-only"> · The last few times</span>
                      </p>
                    </div>
                    {mark && (
                      <button
                        type="button"
                        className="button-quiet"
                        onClick={() => {
                          change(setMark(assessment, skill.id, undefined));
                          setCleared(cleared + 1);
                        }}
                      >
                        Clear mark
                      </button>
                    )}
                  </div>
                  <h1 className="title" tabIndex={-1}>
                    {skill.name}
                  </h1>
                  <p className="summary">{skill.summary}</p>
                </div>
                <MarkControl
                  key={cleared}
                  autoFocus={cleared > 0}
                  marks={profile.scale.marks}
                  value={mark}
                  onChange={(markId) => change(setMark(assessment, skill.id, markId))}
                  label={`${capital(names[by])}’s mark for ${skill.name}`}
                  target={{ markId: skill.target, levelName: profile.levels.find((l) => l.id === levelId)!.name }}
                />
              </div>
            </Words>
          </Stage>
        </Paper>
        <Side
          name={skill.id}
          footer={
            <>
              {index > 0 ? (
                <button type="button" className="button" onClick={() => step(-1)}>
                  Back
                </button>
              ) : (
                <span />
              )}
              {!isLast ? (
                mark ? (
                  <MainButton onClick={() => step(1)}>Next skill</MainButton>
                ) : (
                  <button type="button" className="button" onClick={() => step(1)}>
                    Next skill <span aria-hidden="true">→</span>
                  </button>
                )
              ) : open > 0 ? (
                <button type="button" className="button" onClick={() => show(skills.find((s) => !markOf(assessment, s.id))!.id)}>
                  {capital(count(open, "skill"))} still open <span aria-hidden="true">→</span>
                </button>
              ) : (
                <MainButton onClick={askOrEnd}>Finish</MainButton>
              )}
            </>
          }
        >
          <BehaviourList
            behaviours={skill.behaviours}
            marks={profile.scale.marks}
            skillMark={mark}
            picked={(id) => {
              const found = pickedOf(assessment, skill.id, id);
              if (!found) return undefined;
              const markId = ownMark(assessment, found);
              return found.flag || markId ? { ...found, markId } : undefined;
            }}
            onPick={(behaviour, picked) => change(pick(assessment, skill.id, behaviour, picked))}
          />
          <section>
            <label className="label" htmlFor="note">
              Your note
            </label>
            <textarea
              id="note"
              className="field"
              rows={2}
              placeholder="One moment is enough"
              value={noteOf(assessment, skill.id)}
              onChange={(e) => change(setNote(assessment, skill.id, e.target.value))}
            />
          </section>
        </Side>
      </div>
      <dialog ref={dialog} className="dialog" aria-labelledby="open-both">
        <h2 id="open-both">Open both views?</h2>
        <p>
          After this, your marks and {names[by === "self" ? "lead" : "self"]}’s stay as they are. They are where the conversation
          starts. What you both wrote opens too.
        </p>
        <form method="dialog">
          <button className="button">Keep marking</button>
          <button className="button button-primary" onClick={end}>
            Open both
          </button>
        </form>
      </dialog>
    </>
  );
}
