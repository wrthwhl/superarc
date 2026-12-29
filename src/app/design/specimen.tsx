// Shows every part of the design in one place, to look at, try out and test. No screen of the app.
import { startTransition, StrictMode, useState, ViewTransition } from "react";
import { createRoot } from "react-dom/client";
import { profiles } from "../catalogue.ts";
import { useProfiles } from "../useProfiles.ts";
import { BehaviourList, type Picked } from "./BehaviourList.tsx";
import { CompareCurve, type BothMarks } from "./CompareCurve.tsx";
import { MarkBadge, PersonBadge, Stage } from "./components.tsx";
import "./design.css";
import { MarkIcon, TargetIcon } from "./icons.tsx";
import { hasLook } from "./looks.ts";
import { MarkControl } from "./MarkControl.tsx";
import { Paper, Travels, Words } from "./transitions.tsx";
import "./specimen.css";

const profile = profiles.find((p) => p.id === "software-engineer")!;
const { marks } = profile.scale;
const { behaviours } = profile.requirements[0]!.skill;

function Specimen() {
  const [picked, setPicked] = useState<Record<string, Picked>>({ [behaviours[1]!.id]: { flag: "strength" }, [behaviours[2]!.id]: { markId: "mark-2" } });
  const [target, setTarget] = useState("");
  return (
    <main className="specimen">
      <header className="row spread">
        <div>
          <p className="label">Superarc</p>
          <h1>Design system</h1>
        </div>
        <label className="row">
          Theme
          <select
            className="theme"
            defaultValue=""
            onChange={(e) => {
              document.documentElement.dataset.theme = e.target.value;
            }}
          >
            <option value="">As on this device</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </header>

      <section aria-labelledby="control">
        <div className="row spread">
          <h2 id="control" className="title">
            Mark control
          </h2>
          <label className="row">
            Target
            <select className="theme" defaultValue="" onChange={(e) => setTarget(e.target.value)}>
              <option value="">From the catalogue</option>
              {marks.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <SkillStage target={target} />
      </section>

      <section aria-labelledby="comparison">
        <h2 id="comparison" className="title">
          Two views
        </h2>
        <TwoViews target={target} />
      </section>

      <section aria-labelledby="colours">
        <h2 id="colours" className="title">
          Colours of the marks
        </h2>
        <div className="stages">
          {marks.map(({ id, name }) => (
            <Stage key={id} mark={id} label={name}>
              <div className="row">
                {hasLook(id) && <MarkIcon id={id} />}
                <p className="title">{name}</p>
              </div>
              <ul className="swatches">
                {["ink", "muted", "accent", "target"].map((colour) => (
                  <li key={colour}>
                    <span style={{ background: `var(--stage-${colour})` }} />
                    {colour}
                  </li>
                ))}
              </ul>
            </Stage>
          ))}
        </div>
      </section>

      <section aria-labelledby="pages">
        <h2 id="pages" className="title">
          From page to page
        </h2>
        <TwoPages />
      </section>

      <section aria-labelledby="parts">
        <h2 id="parts" className="title">
          Labels, badges and buttons
        </h2>
        <div className="row">
          <PersonBadge name="Robin" by="self" />
          <span className="label">Robin</span>
          <PersonBadge name="Alex" by="lead" />
          <span className="label">Alex</span>
          <TargetIcon size={22} />
          <span className="label">Target</span>
        </div>
        <div className="row">
          {marks.map(({ id, name }) => (
            <span key={id} className="row">
              {hasLook(id) && <MarkBadge id={id} />}
              <span className="label">{name}</span>
            </span>
          ))}
        </div>
        <div className="row">
          <button type="button" className="button">
            Button
          </button>
          <button type="button" className="button button-primary">
            Main button
          </button>
        </div>
      </section>

      <section aria-labelledby="behaviours">
        <h2 id="behaviours" className="title">
          Behaviours of a skill marked Deliberate
        </h2>
        <BehaviourList
          behaviours={behaviours.slice(0, 4)}
          marks={marks}
          skillMark="mark-3"
          picked={(id) => picked[id]}
          onPick={({ id }, change) => setPicked({ ...picked, [id]: { ...picked[id], ...change } })}
        />
      </section>
    </main>
  );
}

/** Two small pages. The skill, the person and the main button are on both, so they travel. */
function TwoPages() {
  const [second, setSecond] = useState(false);
  const { skill } = profile.requirements[0]!;
  const name = (
    <Travels name="person">
      <span className={second ? "label" : "name-large"}>Robin</span>
    </Travels>
  );
  const button = (
    <Travels name="main-button">
      <button
        type="button"
        className="button button-primary"
        onClick={() => startTransition(() => setSecond(!second))}
      >
        {second ? "Finish" : "Start marking"}
      </button>
    </Travels>
  );
  return (
    <Paper name="stage">
      <Stage mark={second ? "mark-3" : undefined} label={second ? "Second page" : "First page"}>
        <Words name="stage" key={String(second)}>
          <div className="page">
            {second && name}
            <Travels name={skill.id}>
              <h3 className={second ? "title" : "small-title"}>{skill.name}</h3>
            </Travels>
            {second && <p className="summary">{skill.summary}</p>}
            {!second && name}
            {button}
          </div>
        </Words>
      </Stage>
    </Paper>
  );
}

const both = ["self", "lead"] as const;

/** Every combination of marks to try out, with last time's */
function TwoViews({ target }: { target: string }) {
  const [now, setNow] = useState<BothMarks>({ self: "mark-4", lead: "mark-2" });
  const [before, setBefore] = useState<BothMarks>({ self: "mark-3", lead: "mark-3" });
  const names = { self: "Robin", lead: "Alex" };
  return (
    <>
      <div className="row">
        {[
          { when: "now", value: now, set: setNow },
          { when: "in September", value: before, set: setBefore },
        ].flatMap(({ when, value, set }) =>
          both.map((side) => (
            <label key={when + side} className="row">
              {names[side]} {when}
              <select
                className="theme"
                value={value[side] ?? ""}
                onChange={(e) => set({ ...value, [side]: e.target.value || undefined })}
              >
                <option value="">No mark</option>
                {marks.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )),
        )}
      </div>
      <Stage mark={now.self === now.lead ? now.self : undefined} label="Two views">
        <CompareCurve
          marks={marks}
          chosen={now}
          names={names}
          target={{ markId: target || "mark-3", levelName: "Medior" }}
          before={{ chosen: before, label: "Sep" }}
          opening={false}
        />
      </Stage>
    </>
  );
}

/** `target` is a mark to try out as the target. Empty means the one of the catalogue. */
function SkillStage({ target }: { target: string }) {
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<Record<string, string | undefined>>({});
  const { skill, targets } = profile.requirements[index]!;
  const level = useProfiles().find((p) => p.id === profile.id)!.levels.find((l) => l.id === "mid")!;
  const mark = chosen[skill.id];
  const choose = (id: string | undefined) => setChosen({ ...chosen, [skill.id]: id });

  return (
    <ViewTransition>
      <div key={skill.id}>
        <Stage mark={mark} label={skill.name}>
          <div>
            <div className="row spread">
              <div className="row">
                <PersonBadge name="Robin" by="self" />
                <span className="label">Robin</span>
              </div>
              <div className="row">
                {mark && (
                  <button type="button" className="button-quiet" onClick={() => choose(undefined)}>
                    Clear mark
                  </button>
                )}
                <button
                  type="button"
                  className="button-quiet"
                  onClick={() => startTransition(() => setIndex((index + 1) % profile.requirements.length))}
                >
                  Next skill
                </button>
              </div>
            </div>
            <h3 className="title">{skill.name}</h3>
            <p className="summary">{skill.summary}</p>
          </div>
          <MarkControl
            marks={marks}
            value={mark}
            onChange={choose}
            label={`Your mark for ${skill.name}`}
            target={{ markId: target || targets[level.id]!, levelName: level.name }}
          />
        </Stage>
      </div>
    </ViewTransition>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Specimen />
  </StrictMode>,
);
