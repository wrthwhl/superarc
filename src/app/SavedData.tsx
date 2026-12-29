// Plain controls for saved data, without any design. They make saving, export and import usable and testable
// until the real screens exist.
import { useEffect, useState } from "react";
import {
  importFile,
  InvalidDataError,
  isHidden,
  maxDaysApart,
  withOnly,
  writeFile,
  type ExportFile,
  type ImportResult,
  type SavedRecord,
} from "../core/index.ts";
import { browserStore } from "./browserStore.ts";
import { readText, saveFile } from "./files.ts";

// The only line to change when a server takes over.
const store = browserStore();

const lastBackupKey = "superarc:last-backup";

/** What to share of a record. Flags and notes are listed by position. */
interface Choice {
  flags: ReadonlySet<number>;
  notes: ReadonlySet<number>;
}

export function SavedData() {
  const [records, setRecords] = useState<SavedRecord[]>();
  const [choices, setChoices] = useState<ReadonlyMap<string, Choice>>(new Map());
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const [lasting, setLasting] = useState(false);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [problems, setProblems] = useState<string[]>([]);

  /** Runs an action, shows its message or problem, and brings the page up to date. */
  async function run(action: () => Promise<string>) {
    setMessage("");
    setProblems([]);
    try {
      const done = await action();
      const [saved, persisted] = await Promise.all([store.list(), navigator.storage.persisted()]);
      // All in one update, so that the page moves once and not several times.
      setMessage(done);
      setRecords(saved);
      setLastBackup(localStorage.getItem(lastBackupKey));
      setLasting(persisted);
    } catch (error) {
      setProblems(error instanceof InvalidDataError ? error.problems : [String(error)]);
    }
  }

  useEffect(() => {
    void run(async () => "").then(() => setReady(true));
  }, []);

  async function exportFile(kind: ExportFile["kind"], content: SavedRecord[]): Promise<string> {
    const now = new Date();
    const outcome = await saveFile(`superarc-${kind}-${localDate(now)}.json`, writeFile(kind, content, now));
    if (outcome === "cancelled") return "Nothing was exported.";
    if (kind === "backup") localStorage.setItem(lastBackupKey, now.toISOString());
    const what = `${kind === "backup" ? "Backup" : "Hand-over"} with ${count(content.length, "record")}`;
    return outcome === "saved" ? `${what} saved.` : `${what} sent to your downloads.`;
  }

  async function importChosen(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    await run(async () => {
      const result = await importFile(await readText(file), store);
      // Asked only once there is something to keep, since some browsers put the question to the person.
      // Not awaited, because the import is done whatever the answer.
      if (result.added.length > 0) void navigator.storage.persist().then(setLasting);
      return summary(result);
    });
    input.value = ""; // so the same file can be chosen again
  }

  function choose(id: string, choice: Choice | undefined) {
    const next = new Map(choices);
    if (choice) next.set(id, choice);
    else next.delete(id);
    setChoices(next);
  }

  const chosen = (records ?? []).flatMap((record) => {
    const choice = choices.get(record.id);
    return choice && !isHidden(record, records!) ? withOnly(record, choice.flags, choice.notes) : [];
  });

  return (
    <section aria-labelledby="saved-data">
      <h2 id="saved-data">Saved data</h2>
      <p>Everything you save stays in this browser. Nothing is sent anywhere.</p>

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

      <p>
        <label>
          Import a backup or a hand-over{" "}
          {/* The HTML file already shows this, before the script that handles it has loaded. */}
          <input
            type="file"
            accept=".json,application/json"
            disabled={!ready}
            onChange={(e) => importChosen(e.currentTarget)}
          />
        </label>
      </p>

      {records?.length === 0 && <p>Nothing is saved yet.</p>}
      {records && records.length > 0 && (
        <>
          <h3>Backup, for yourself</h3>
          <p>
            One file with everything saved here. Keep it to yourself.{" "}
            {lastBackup ? `Last backup: ${new Date(lastBackup).toLocaleString()}.` : "There is no backup yet."}{" "}
            {lasting
              ? "This browser has agreed to keep your data."
              : "This browser may delete your data to free space or after a long time without a visit."}
          </p>
          <button type="button" onClick={() => run(async () => exportFile("backup", await store.list()))}>
            Export a backup
          </button>

          <h3>Hand-over, for the other person</h3>
          <p>Choose what to share. The file holds only what you tick, and anyone who has it can read it.</p>
          <ul>
            {records.map((record) => (
              <li key={record.id}>
                {isHidden(record, records) ? (
                  <HiddenAssessment record={record} />
                ) : (
                  <RecordChoice record={record} choice={choices.get(record.id)} onChange={(c) => choose(record.id, c)} />
                )}
                <button
                  type="button"
                  aria-label={`Delete ${title(record)}`}
                  onClick={() => {
                    if (!confirm(`Delete ${title(record)} from this browser?`)) return;
                    choose(record.id, undefined);
                    void run(async () => {
                      await store.remove(record.id);
                      return `Deleted ${title(record)}.`;
                    });
                  }}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
          <button type="button" disabled={chosen.length === 0} onClick={() => run(() => exportFile("hand-over", chosen))}>
            Export a hand-over
          </button>
        </>
      )}
    </section>
  );
}

function RecordChoice(props: { record: SavedRecord; choice?: Choice; onChange: (choice: Choice | undefined) => void }) {
  const { record, choice, onChange } = props;
  const skillName = (id: string) => record.wording.skills.find((s) => s.id === id)?.name;
  const markName = (id: string) => record.wording.scale.marks.find((m) => m.id === id)?.name;

  const box = (list: keyof Choice, i: number, label: string) => (
    <li key={`${list}-${i}`}>
      <label>
        <input
          type="checkbox"
          disabled={!choice}
          checked={choice?.[list].has(i) ?? false}
          onChange={(e) => {
            const next = new Set(choice![list]);
            if (e.target.checked) next.add(i);
            else next.delete(i);
            onChange({ ...choice!, [list]: next });
          }}
        />{" "}
        {label}
      </label>
    </li>
  );

  return (
    <fieldset>
      <legend>{title(record)}</legend>
      <label>
        <input
          type="checkbox"
          checked={!!choice}
          onChange={(e) => onChange(e.target.checked ? { flags: new Set(), notes: new Set() } : undefined)}
        />{" "}
        {record.type === "assessment" ? "Share all marks" : "Share the focus skills"}
      </label>
      {record.type === "assessment" ? (
        <ul>
          {record.assessment.marks.map((m) => (
            <li key={m.skillId}>
              {skillName(m.skillId)}: {markName(m.markId)}
            </li>
          ))}
          {record.assessment.flags.map((f, i) => box("flags", i, `Flag, ${f.kind}, ${skillName(f.skillId)}: ${f.behaviour}`))}
          {record.assessment.notes.map((n, i) =>
            box("notes", i, `Note${n.skillId ? `, ${skillName(n.skillId)}` : ""}: ${n.text}`),
          )}
        </ul>
      ) : (
        <ul>
          {record.focus.skills.map((s) => (
            <li key={s.skillId}>
              {skillName(s.skillId)}: {s.behaviours.map((b) => b.behaviour).join("; ")}. First step: {s.firstStep}
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

/** Shows that an assessment is here, and nothing that hints at its marks. */
function HiddenAssessment({ record }: { record: SavedRecord }) {
  if (record.type !== "assessment") return null;
  const { by, marks, levelId } = record.assessment;
  const { profile, skills } = record.wording;
  // In the order of the profile, not in the order they were marked.
  const marked = skills.filter((s) => marks.some((m) => m.skillId === s.id)).map((s) => s.name);
  return (
    <fieldset>
      <legend>{title(record)}</legend>
      <p>
        The marks and any flags or notes are here, but hidden. They open once{" "}
        {by === "self" ? "the lead's assessment" : "the person's own assessment"} for the same person, profile and level
        ({profile.name}, {profile.levels.find((l) => l.id === levelId)?.name}) marks the same skills:{" "}
        {marked.join(", ")}. The two may be dated up to {maxDaysApart} days apart.
      </p>
    </fieldset>
  );
}

function title(record: SavedRecord): string {
  if (record.type === "focus") return `Focus skills of ${record.focus.person}, ${record.focus.date}`;
  const { person, by, date } = record.assessment;
  return `${by === "self" ? "Own" : "Lead's"} assessment of ${person}, ${date}`;
}

function summary({ kind, added, unchanged, different }: ImportResult): string {
  const parts = [`${kind === "backup" ? "Backup" : "Hand-over"} read: ${count(added.length, "record")} added.`];
  if (unchanged.length > 0) parts.push(`Already here: ${unchanged.length}.`);
  if (different.length > 0) {
    parts.push(
      `Already here with other content, and left as saved: ${different.map(title).join("; ")}.`,
      "To use the file's version, delete the saved one and import again.",
    );
  }
  return parts.join(" ");
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/** The day where the person is, not in UTC. */
function localDate(date: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
