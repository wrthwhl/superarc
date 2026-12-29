import { startTransition, useEffect, useRef, useState, type FormEvent } from "react";
import { areBothOpen, isHidden, otherSide, writeFile, type AssessmentRecord, type Profile, type SavedRecord } from "../../core/index.ts";
import { MarkIcon } from "../design/icons.tsx";
import { hasLook } from "../design/looks.ts";
import { saveFile } from "../files.ts";
import { capital, count, dayOf, monthOf, namesOf, newAssessment, otherOf, profileFor, reviewsOf, today, waitsFor } from "../review.ts";
import { addressOf, type Go } from "../routes.ts";
import { askToKeep, type Records } from "../useRecords.ts";
import { MainButton, OpenFile, Page, RoleAndLevel, Say } from "./parts.tsx";

const leadKey = "superarc:lead";
/** How many lines the list has. index.html reads it to leave room for them before the list itself is read. */
const rowsKey = "superarc:rows";

/** Where a lead starts: everyone's reviews, and setting up a new one. */
export function Home({ profiles, records, go }: { profiles: Profile[]; records: Records; go: Go }) {
  const saved = records.all;
  const reviews = saved && reviewsOf(saved);
  const focus = saved?.filter((r) => r.type === "focus") ?? [];
  const rows = reviews && reviews.length + focus.length;

  useEffect(() => {
    if (rows === undefined) return;
    localStorage.setItem(rowsKey, String(rows));
    document.documentElement.style.setProperty("--rows", String(rows));
    document.documentElement.toggleAttribute("data-rows", rows > 0);
  }, [rows]);

  return (
    <>
      <Page
        name="home"
        label="Reviews"
        stage={
          <>
            <div className="who">
              <p className="label">Reviews</p>
            </div>
            <Say word="Team">
              You mark a person’s skills, and they mark their own. Neither sees the other’s marks before both have finished.
            </Say>
            <ul className="reviews">
              {reviews?.map((record) => (
                <Review key={record.id} record={record} saved={saved!} profiles={profiles} records={records} />
              ))}
              {focus.map((record) => (
                <li key={record.id}>
                  <div>
                    <b>
                      <a href={addressOf({ page: "start", id: record.id })}>{record.focus.person}</a>
                    </b>
                    <span>Focus skills, {monthOf(record.focus.date)}</span>
                  </div>
                  <span>
                    {record.focus.followUp
                      ? `You talk again on ${dayOf(record.focus.followUp)}`
                      : record.focus.skills.map((s) => record.wording.skills.find((w) => w.id === s.skillId)!.name).join(", ")}
                  </span>
                  <Delete what={`the focus skills of ${record.focus.person}`} id={record.id} records={records} />
                </li>
              ))}
            </ul>
            <Marks profile={profiles[0]!} />
          </>
        }
        side={<SetUp profiles={profiles} records={records} go={go} />}
        footer={
          <>
            <span />
            <MainButton type="submit" form="set-up">
              Set up
            </MainButton>
          </>
        }
      />
      <YourData records={records} />
    </>
  );
}

function Review(props: { record: AssessmentRecord; saved: SavedRecord[]; profiles: Profile[]; records: Records }) {
  const { record, saved, profiles, records } = props;
  const { assessment, wording, draft } = record;
  const { person, by, lead } = assessment;
  const hidden = isHidden(record, saved);
  const waits = waitsFor(record, saved) !== undefined;
  const profile = profileFor(profiles, assessment);
  const other = namesOf(assessment)[otherOf[by]];
  const otherIsDone = otherSide(record, saved) !== undefined;
  const levelName = wording.profile.levels.find((l) => l.id === assessment.levelId)?.name;

  const state = hidden
    ? `${capital(namesOf(assessment)[by])} has finished. Your turn`
    : waits
      ? `Finished. Opens when ${other} has too`
      : draft
        ? `${assessment.marks.length} of ${profile?.requirements.length ?? "?"} marked${by === "lead" && lead ? ` by ${lead}` : ""}${otherIsDone ? `. ${capital(other)} has finished` : ""}`
        : areBothOpen(record, saved)
          ? `Both finished, ${monthOf(assessment.date)}`
          : "Finished";
  // Someone cannot go on marking with a profile that is gone. What is finished stays readable.
  const open = !waits && (profile !== undefined || (!draft && !hidden));
  return (
    <li>
      <div>
        <b>
          {open ? <a href={addressOf({ page: draft || hidden ? "start" : "finished", id: record.id })}>{person}</a> : person}
        </b>
        <span>
          {wording.profile.name}, {levelName}
          {by === "self" && ", own marks"}
        </span>
      </div>
      <span>{state}</span>
      <Delete what={`the ${draft ? "unfinished " : ""}marks ${by === "self" ? `of ${person}` : `by ${namesOf(assessment).lead} for ${person}`}`} id={record.id} records={records} />
    </li>
  );
}

function Delete({ what, id, records }: { what: string; id: string; records: Records }) {
  return (
    <button
      type="button"
      className="button-quiet"
      aria-label={`Delete ${what}`}
      onClick={() => confirm(`Delete ${what}? There is no way to undo this.`) && void records.remove(id)}
    >
      Delete
    </button>
  );
}

function SetUp({ profiles, records, go }: { profiles: Profile[]; records: Records; go: Go }) {
  const [profileId, setProfile] = useState(profiles[0]!.id);
  const [levelId, setLevel] = useState(profiles[0]!.levels[0]!.id);
  const people = [...new Set(records.all?.map((r) => (r.type === "focus" ? r.focus : r.assessment).person))];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const [person, lead] = ["person", "lead"].map((name) => String(form.get(name)).trim()) as [string, string];
    const profile = profiles.find((p) => p.id === profileId)!;
    const id = crypto.randomUUID();
    localStorage.setItem(leadKey, lead);
    askToKeep();
    startTransition(() => {
      records.keep(
        {
          id,
          type: "assessment",
          draft: true,
          assessment: newAssessment({ person, lead, levelId }, "lead", profile, today()),
          wording: { profile, scale: profile.scale, skills: [] },
        },
        profile,
      );
      go({ page: "start", id });
    });
  }

  return (
    // "dialog" does nothing here. Without it, pressing Enter before the script runs would send the names to the server.
    <form id="set-up" className="set-up" method="dialog" onSubmit={submit}>
      <h2 className="label">Next review</h2>
      <label>
        <span className="label">Who is it about?</span>
        <input className="field" name="person" required pattern=".*\S.*" autoComplete="off" list="people" placeholder="Their name" />
      </label>
      <datalist id="people">
        {people.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <label>
        <span className="label">Your name, as their lead</span>
        <LeadName />
      </label>
      <RoleAndLevel
        profiles={profiles}
        profileId={profileId}
        levelId={levelId}
        onChange={(profile, level) => {
          setProfile(profile);
          setLevel(level);
        }}
      />
      <p className="hint">Only you set the role and level. The next page has a link that gives them to the person.</p>
    </form>
  );
}

/** Remembers the lead's name from last time. */
function LeadName() {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current!.value ||= localStorage.getItem(leadKey) ?? "";
  }, []);
  return <input ref={input} className="field" name="lead" required pattern=".*\S.*" autoComplete="given-name" />;
}

/** What the four marks mean. On the first visit it fills the place of the list. */
export function Marks({ profile }: { profile: Profile }) {
  return (
    <div className="four-marks">
      <h2 className="label">The {count(profile.scale.marks.length, "mark")}</h2>
      <ul>
        {profile.scale.marks.map(({ id, name, meaning }) => (
          <li key={id}>
            {hasLook(id) && <MarkIcon id={id} size={26} />}
            <b>{name}</b>
            <span>{meaning}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const backupKey = "superarc:last-backup";

function YourData({ records }: { records: Records }) {
  const [message, setMessage] = useState("");
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const [lasting, setLasting] = useState(false);
  const { all } = records;

  useEffect(() => {
    if (!all) return;
    setLastBackup(localStorage.getItem(backupKey));
    void navigator.storage?.persisted?.().then(setLasting);
  }, [all]);

  async function backUp() {
    const now = new Date();
    const outcome = await saveFile(`superarc-backup-${today()}.json`, writeFile("backup", all!, now));
    if (outcome === "cancelled") return setMessage("Nothing was saved.");
    localStorage.setItem(backupKey, now.toISOString());
    setLastBackup(now.toISOString());
    setMessage(outcome === "saved" ? "Backup saved." : "Backup sent to your downloads.");
  }

  return (
    <section className="your-data" aria-labelledby="your-data">
      <h2 className="label" id="your-data">
        Your data
      </h2>
      <p>Everything stays in this browser. Nothing is sent anywhere.</p>
      <div className="your-data-actions">
        <OpenFile label="Open a file" records={records} disabled={!all} />
        {all && all.length > 0 && (
          <div>
            <button type="button" className="button" onClick={() => void backUp()}>
              Save a backup
            </button>
            <p role="status">{message}</p>
          </div>
        )}
      </div>
      {all && all.length > 0 && (
        <p className="hint">
          {lastBackup ? `Last backup: ${new Date(lastBackup).toLocaleString()}.` : "There is no backup yet."}{" "}
          {lasting
            ? "This browser has agreed to keep your data."
            : "This browser may delete your data to free space or after a long time without a visit."}{" "}
          A backup holds everything, so keep it to yourself.
        </p>
      )}
    </section>
  );
}
