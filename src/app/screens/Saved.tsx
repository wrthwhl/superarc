import { startTransition, useState } from "react";
import { writeFile, type FocusRecord, type Pair } from "../../core/index.ts";
import { Travels } from "../design/transitions.tsx";
import { saveFile } from "../files.ts";
import { dayOf, monthOf, namesOf, resultOf, today } from "../review.ts";
import type { Go } from "../routes.ts";
import { MainButton, Page, Say } from "./parts.tsx";

/** The result of a review: what the person works on, and a file so that both have the same. */
export function Saved(props: {
  record: FocusRecord;
  /** The two assessments, unless one of them is gone */
  pair: Pair | undefined;
  go: Go;
  canChange: boolean;
}) {
  const { record, pair, go, canChange } = props;
  const { focus, wording } = record;
  const [message, setMessage] = useState("");
  const names = namesOf({ person: focus.person, lead: pair?.lead.assessment.lead ?? pair?.self.assessment.lead });
  const result = pair && !record.received ? resultOf(pair, record) : undefined;
  const other = result && names[result.to];

  return (
    <Page
      name="saved"
      label="The result"
      stage={
        <>
          <div className="who">
            <p className="label">
              {pair ? `${names.self} and ${names.lead}` : names.self} · {monthOf(focus.date)}
            </p>
          </div>
          <Say word="Saved">
            {focus.followUp
              ? `You talk again on ${dayOf(focus.followUp)}, about the skills with different marks that are left.`
              : "Look at these again in the next review."}
          </Say>
          <div>
            <h2 className="title">{names.self}’s focus until the next review</h2>
            <ol className="agreed">
              {focus.skills.map(({ skillId, behaviours, firstStep }) => (
                <li key={skillId}>
                  <Travels name={skillId}>
                    <b>{wording.skills.find((s) => s.id === skillId)!.name}</b>
                  </Travels>
                  <p>{firstStep}</p>
                  <ul>
                    {behaviours.map((b) => (
                      <li key={b.behaviourId}>{b.behaviour}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </div>
        </>
      }
      side={
        <section>
          <h2 className="label">For both of you</h2>
          <p className="read">
            {other
              ? `It is saved in this browser. ${other} gets a file with both views${result.isComplete ? " and all notes" : ""}, the focus skills and the first steps.`
              : "It is saved in this browser."}
          </p>
          {result && !result.isComplete && (
            <p className="hint">What you wrote yourself is not in it. {other} has what you shared before.</p>
          )}
          <p role="status">{message}</p>
        </section>
      }
      footer={
        result && (
          <>
            {canChange ? (
              <button type="button" className="button" onClick={() => startTransition(() => go({ page: "focus", id: pair!.self.id }))}>
                Change
              </button>
            ) : (
              <span />
            )}
            <MainButton
              onClick={() =>
                void saveFile(`superarc-result-${today()}.json`, writeFile("hand-over", result.records, new Date())).then((outcome) =>
                  setMessage(
                    outcome === "cancelled"
                      ? "Nothing was saved."
                      : `${outcome === "saved" ? "Saved" : "It is in your downloads"}. Send the file to ${other}.`,
                  ),
                )
              }
            >
              Save the file for {other}
            </MainButton>
          </>
        )
      }
    />
  );
}
