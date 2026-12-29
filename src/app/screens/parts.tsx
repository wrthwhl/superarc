import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Profile } from "../../core/index.ts";
import { PersonBadge, Stage } from "../design/components.tsx";
import { Paper, Travels, Words } from "../design/transitions.tsx";
import { readText } from "../files.ts";
import { problemsOf, type Records } from "../useRecords.ts";

/** The two sheets that every page has: the stage, and a smaller one beside it, below it on a narrow screen. */
export function Page(props: { name: string; label: string; stage: ReactNode; side: ReactNode; footer?: ReactNode }) {
  const { name, label, stage, side, footer } = props;
  return (
    <div className="sheets">
      <Paper name="stage">
        <Stage mark={undefined} label={label}>
          <Words name="stage" key={name}>
            <div className="stage-words">{stage}</div>
          </Words>
        </Stage>
      </Paper>
      <Side name={name} footer={footer}>
        {side}
      </Side>
    </div>
  );
}

export function Side({ name, footer, children }: { name: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <Paper name="side">
      <aside className="side">
        <Words name="side" key={name}>
          <div className="side-words">{children}</div>
        </Words>
        {footer && (
          <Paper name="footer">
            <div className="side-footer">{footer}</div>
          </Paper>
        )}
      </aside>
    </Paper>
  );
}

/** Whose screen it is */
export function Who({ name, by, children }: { name: string; by: "self" | "lead"; children?: ReactNode }) {
  return (
    <div className="who">
      <PersonBadge name={name} by={by} />
      <p className="label">
        {name}
        {children}
      </p>
    </div>
  );
}

/** The large word at the top of a page without a curve, with a sentence below it */
export function Say({ word, children }: { word: ReactNode; children: ReactNode }) {
  return (
    <div className="say">
      <h1 tabIndex={-1}>{word}</h1>
      <p>{children}</p>
    </div>
  );
}

/** The one button that leads on. It travels from page to page. */
export function MainButton({ children, ...button }: { children: ReactNode; onClick?: () => void; type?: "submit"; form?: string; disabled?: boolean }) {
  return (
    <Travels name="main-button">
      <button type="button" className="button button-primary" {...button}>
        {children} <span aria-hidden="true">→</span>
      </button>
    </Travels>
  );
}

export function RoleAndLevel(props: {
  profiles: Profile[];
  profileId: string;
  levelId: string;
  onChange: (profileId: string, levelId: string) => void;
}) {
  const { profiles, profileId, levelId, onChange } = props;
  const levels = profiles.find((p) => p.id === profileId)!.levels;
  // The page from the HTML file shows this before the script runs. A choice made that early would be lost.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <div className="role-level">
      <label>
        <span className="label">Role</span>
        <select
          className="role"
          disabled={!ready}
          value={profileId}
          onChange={(e) => {
            const next = profiles.find((p) => p.id === e.target.value)!;
            onChange(next.id, (next.levels.find((l) => l.id === levelId) ?? next.levels[0]!).id);
          }}
        >
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset disabled={!ready}>
        <legend className="label">Level</legend>
        <div className="segments">
          {levels.map((level) => (
            <label key={level.id}>
              <input
                type="radio"
                name="level"
                value={level.id}
                checked={level.id === levelId}
                onChange={() => onChange(profileId, level.id)}
              />
              <span>{level.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

/** Reads a file from the other person, or a backup. It says what happened, right where the file was chosen. */
export function OpenFile({ label, records, disabled }: { label: string; records: Records; disabled?: boolean }) {
  const [message, setMessage] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  async function open(file: File | undefined) {
    if (!file) return;
    setMessage("");
    setProblems([]);
    try {
      const { kind, added, unchanged, updated, different } = await records.importText(await readText(file));
      const what = kind === "backup" ? "Backup" : "File";
      setMessage(
        [
          `${what} opened: ${added.length} added.`,
          updated.length > 0 && `Updated: ${updated.length}.`,
          unchanged.length > 0 && `Already here: ${unchanged.length}.`,
          different.length > 0 &&
            `Already here with other content, and left as saved: ${different.length}. To use the file's version, delete the saved one first.`,
        ]
          .filter(Boolean)
          .join(" "),
      );
    } catch (error) {
      setProblems(problemsOf(error));
    }
    input.current!.value = ""; // so the same file can be chosen again
  }

  return (
    <div className="open-file">
      {/* The page from the HTML file already shows this, before the script that handles it has loaded. */}
      <label className="button">
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          disabled={disabled}
          onChange={(e) => void open(e.currentTarget.files?.[0])}
        />
        {label}
      </label>
      <p role="status">{message}</p>
      <div role="alert">
        {problems.length > 0 && (
          <>
            <p>That did not work. Your saved data was not changed.</p>
            <ul>
              {problems.map((problem, i) => (
                <li key={i}>{problem}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
