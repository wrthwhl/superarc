import { startTransition, useState } from "react";
import {
  ownMark,
  withOnly,
  writeFile,
  type AssessmentRecord,
  type PickedBehaviour,
  type Profile,
} from "../../core/index.ts";
import { DiffersIcon, FlagIcon, MarkIcon } from "../design/icons.tsx";
import { hasLook } from "../design/looks.ts";
import { Travels } from "../design/transitions.tsx";
import { saveFile } from "../files.ts";
import { capital, count, namesOf, otherOf, today } from "../review.ts";
import type { Go } from "../routes.ts";
import type { Records } from "../useRecords.ts";
import { MainButton, OpenFile, Page, Say, Who } from "./parts.tsx";

/** After the last mark: what was chosen, and handing it over. Once both have finished, the comparison takes its place. */
export function Finished(props: { record: AssessmentRecord; profile: Profile | undefined; records: Records; go: Go }) {
  const { record, profile, records, go } = props;
  const { assessment } = record;
  const { by } = assessment;
  const names = namesOf(assessment);
  const other = names[otherOf[by]];
  const marked = count(assessment.marks.length, "mark");

  return (
    <Page
      name="finished"
      label="Finished"
      stage={
        <>
          <Who name={names[by]} by={by}>
            {" "}
            · Finished
          </Who>
          <Say word="Done">
            {/* Older files do not say who the lead is. */}
            {capital(other)} gets a file with your {marked}
            {assessment.behaviours.length > 0 && " plus what you chose for single behaviours"}. What you wrote goes along only if
            you tick it. The file stays closed until {other} has finished too.
          </Say>
          <Cards record={record} />
        </>
      }
      side={<HandOver key={record.id} record={record} other={other} records={records} />}
      footer={
        <>
          {profile ? (
            <button
              type="button"
              className="button"
              onClick={() =>
                startTransition(() => {
                  records.keep({ ...record, draft: true }, profile);
                  go({ page: "mark", id: record.id, skillId: profile.requirements.at(-1)!.skill.id }, { replace: true });
                })
              }
            >
              Back
            </button>
          ) : (
            <span />
          )}
          <MainButton type="submit" form="hand-over">
            Save the file for {other}
          </MainButton>
        </>
      }
    />
  );
}

/** One card per skill, with the mark and how many behaviours were picked out */
function Cards({ record: { assessment, wording } }: { record: AssessmentRecord }) {
  return (
    <ul className="cards">
      {assessment.marks.map(({ skillId, markId }) => {
        const mark = wording.scale.marks.find((m) => m.id === markId)!;
        return (
          <li key={skillId}>
            <div>
              <Travels name={skillId}>
                <b>{wording.skills.find((s) => s.id === skillId)!.name}</b>
              </Travels>
              <Counts assessment={assessment} skillId={skillId} />
            </div>
            <span>
              {mark.name}
              {hasLook(mark.id) && <MarkIcon id={mark.id} size={24} />}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Counts({ assessment, skillId }: { assessment: AssessmentRecord["assessment"]; skillId: string }) {
  const picked = assessment.behaviours.filter((b) => b.skillId === skillId);
  const flagged = (flag: string) => picked.filter((b) => b.flag === flag).length;
  const [strengths, focuses, differ] = [flagged("strength"), flagged("focus"), picked.filter((b) => ownMark(assessment, b)).length];
  if (picked.length === 0) return null;
  return (
    <small>
      {strengths > 0 && (
        <span>
          <FlagIcon kind="strength" size={14} />
          {strengths} {strengths === 1 ? "strength" : "strengths"}
        </span>
      )}
      {focuses > 0 && (
        <span>
          <FlagIcon kind="focus" size={14} />
          {focuses} focus {focuses === 1 ? "point" : "points"}
        </span>
      )}
      {differ > 0 && (
        <span>
          <DiffersIcon size={14} />
          {differ} {differ === 1 ? "differs" : "differ"}
        </span>
      )}
    </small>
  );
}

const reasons = { strength: "On a strength", focus: "On a focus" };

function HandOver({ record, other, records }: { record: AssessmentRecord; other: string; records: Records }) {
  const { assessment, wording } = record;
  const { behaviours, notes } = assessment;
  const [words, setWords] = useState<{ comments: ReadonlySet<number>; notes: ReadonlySet<number> }>({
    comments: new Set(),
    notes: new Set(),
  });
  const [message, setMessage] = useState("");
  const skillName = (id: string | undefined) => wording.skills.find((s) => s.id === id)?.name;
  const everything = {
    comments: new Set(behaviours.flatMap((b, i) => (b.comment ? i : []))),
    notes: new Set(notes.map((_, i) => i)),
  };
  const written = everything.comments.size + everything.notes.size;
  const allTicked = words.comments.size + words.notes.size === written;

  const box = (list: keyof typeof words, i: number, title: string, text: string, behaviour?: string) => (
    <li key={`${list} ${i}`}>
      <label>
        <input
          type="checkbox"
          checked={words[list].has(i)}
          onChange={(e) => {
            const next = new Set(words[list]);
            if (e.target.checked) next.add(i);
            else next.delete(i);
            setWords({ ...words, [list]: next });
          }}
        />
        <span>
          <span className="label">{title}</span>
          {behaviour && <span>{behaviour}</span>}
          <q>{text}</q>
        </span>
      </label>
    </li>
  );
  const reason = (b: PickedBehaviour) => `${b.flag ? reasons[b.flag] : "On what differs"} · ${skillName(b.skillId)}`;

  return (
    <>
      <form
        id="hand-over"
        onSubmit={(event) => {
          event.preventDefault();
          void saveFile(`superarc-hand-over-${today()}.json`, writeFile("hand-over", [withOnly(record, words)], new Date())).then((outcome) =>
            setMessage(
              outcome === "cancelled"
                ? "Nothing was saved."
                : `${outcome === "saved" ? "Saved" : "It is in your downloads"}. Send the file to ${other}.${allTicked ? "" : " What you did not tick is not in it."}`,
            ),
          );
        }}
      >
        <div className="heading-row">
          <h2 className="label">Also share your words</h2>
          {written > 1 && (
            <button type="button" className="link" onClick={() => setWords(allTicked ? { comments: new Set(), notes: new Set() } : everything)}>
              {allTicked ? "Untick all" : "Tick all"}
            </button>
          )}
        </div>
        {written === 0 ? (
          <p className="hint">You haven’t written anything.</p>
        ) : (
          <ul className="ticks">
            {behaviours.map((b, i) => b.comment && box("comments", i, reason(b), b.comment, b.behaviour))}
            {notes.map((n, i) => box("notes", i, `Note${n.skillId ? ` · ${skillName(n.skillId)}` : ""}`, n.text))}
          </ul>
        )}
        <p role="status">{message}</p>
      </form>
      <section>
        <h2 className="label">Did {other} send you a file?</h2>
        <OpenFile label="Open the file" records={records} />
        <p className="hint">It opens both views at once. After that, your marks stay as they are.</p>
      </section>
    </>
  );
}
