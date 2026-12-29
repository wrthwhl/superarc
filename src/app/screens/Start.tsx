import { startTransition, useState } from "react";
import { otherSide, sameReview, type Profile } from "../../core/index.ts";
import { LockIcon, TargetIcon } from "../design/icons.tsx";
import { Travels } from "../design/transitions.tsx";
import { capital, count, namesOf, newAssessment, profileFor, skillsOf } from "../review.ts";
import { addressOf, type Go, type Invite } from "../routes.ts";
import { askToKeep, type Records } from "../useRecords.ts";
import type { AssessmentRecord } from "../../core/index.ts";
import { Marks } from "./Home.tsx";
import { MainButton, OpenFile, Page, RoleAndLevel, Say, Who } from "./parts.tsx";

/**
 * The page before the first mark. It has three forms: for the person who follows their lead's link, for the lead who
 * has set up a review, and for whoever received a file from the other side and has not marked yet.
 */
export function Start(props: {
  profiles: Profile[];
  records: Records;
  go: Go;
  about: Invite | AssessmentRecord["assessment"];
  by: "self" | "lead";
  date: string;
  /** One's own assessment, once it exists */
  own: AssessmentRecord | undefined;
}) {
  const { profiles, records, go, about, by, date, own } = props;
  const saved = records.all ?? [];
  const profile = profileFor(profiles, about)!;
  const names = namesOf(about);
  const skills = skillsOf(profile, about.levelId);
  const draftHere = own ?? { assessment: newAssessment({ ...about, lead: about.lead }, by, profile, date) };
  /** The other side's finished assessment, which stays closed for now */
  const theirs = own
    ? otherSide(own, saved)
    : saved.find((r): r is AssessmentRecord => r.type === "assessment" && !r.draft && sameReview(r.assessment, draftHere.assessment));
  const started = own && own.assessment.marks.length > 0;

  function start() {
    askToKeep();
    const id = own?.id ?? crypto.randomUUID();
    const marked = new Set(own?.assessment.marks.map((m) => m.skillId));
    const skillId = (skills.find((s) => !marked.has(s.id)) ?? skills.at(-1)!).id;
    startTransition(() => {
      if (!own) {
        const wording = { profile, scale: profile.scale, skills: [] };
        records.keep({ id, type: "assessment", draft: true, assessment: draftHere.assessment, wording }, profile);
        // So that the Back button leads to the assessment, and not to the link that would start another one.
        go({ page: "start", id }, { replace: true });
      }
      go({ page: "mark", id, skillId });
    });
  }

  const footer = (
    <>
      <span />
      <MainButton onClick={start}>{started ? "Go on marking" : "Start marking"}</MainButton>
    </>
  );

  if (theirs) {
    return (
      <Page
        name="closed"
        label="A closed assessment"
        stage={
          <>
            <Who name={names[by]} by={by}>
              {" "}
              · From {names[by === "lead" ? "self" : "lead"]}
            </Who>
            <Say word="Closed">
              {capital(names[by === "lead" ? "self" : "lead"])} has marked {count(theirs.assessment.marks.length, "skill")}. Everything
              opens at once, when you have finished too.
            </Say>
            <ul className="cards" data-closed>
              {theirs.wording.skills
                .filter((s) => theirs.assessment.marks.some((m) => m.skillId === s.id))
                .map((skill) => (
                  <li key={skill.id}>
                    <Travels name={skill.id}>
                      <b>{skill.name}</b>
                    </Travels>
                    <span>
                      Closed
                      <LockIcon />
                    </span>
                  </li>
                ))}
            </ul>
          </>
        }
        side={
          <>
            <section>
              <h2 className="label">Why it stays closed</h2>
              <p className="read">
                So that neither view steers the other. What was written or pinned stays closed as well, because it would give the
                marks away.
              </p>
            </section>
            <WhatToGoBy />
          </>
        }
        footer={footer}
      />
    );
  }

  if (by === "lead") {
    return (
      <Page
        name="start"
        label="A new review"
        stage={
          <>
            <Who name={names.lead} by="lead">
              {" "}
              · Next review
            </Who>
            <Say word={<PersonName name={names.self} />}>
              {profile.name}, {profile.levels.find((l) => l.id === about.levelId)!.name}. You both mark the same{" "}
              {count(skills.length, "skill")}, each alone.
            </Say>
            <Needs profile={profile} levelId={about.levelId} />
          </>
        }
        side={
          <>
            <ShareLink invite={{ person: names.self, lead: names.lead, profileId: profile.id, levelId: about.levelId }} />
            <section>
              <h2 className="label">Did {names.self} send you a file?</h2>
              <p className="hint">Open it before or after you mark. It stays closed until you have finished.</p>
              <OpenFile label={`Open ${names.self}’s file`} records={records} />
            </section>
            <WhatToGoBy />
          </>
        }
        footer={footer}
      />
    );
  }

  return <PersonStart {...{ profiles, profile, footer, names }} levelId={about.levelId} />;
}

/** The person can look at other roles and levels. Only the lead sets them, so nothing is saved. */
function PersonStart(props: {
  profiles: Profile[];
  profile: Profile;
  levelId: string;
  names: { self: string; lead: string };
  footer: React.ReactNode;
}) {
  const { profiles, profile, levelId, names, footer } = props;
  const [look, setLook] = useState({ profileId: profile.id, levelId });
  const shown = profiles.find((p) => p.id === look.profileId)!;
  const isOther = look.profileId !== profile.id || look.levelId !== levelId;
  const skillCount = profile.requirements.length;
  return (
    <Page
      name="start"
      label="Your next review"
      stage={
        <>
          <div className="person-top">
            <p className="label">Your next review</p>
            <Say word={<PersonName name={names.self} />}>
              {isOther ? (
                <>
                  You are only looking. Yours stays {profile.name}, {profile.levels.find((l) => l.id === levelId)!.name}.{" "}
                  <button type="button" className="link" onClick={() => setLook({ profileId: profile.id, levelId })}>
                    Back to yours
                  </button>
                </>
              ) : (
                `${capital(names.lead)} set your role and level. You can look at others too, and nothing changes.`
              )}
            </Say>
            <RoleAndLevel profiles={profiles} {...look} onChange={(profileId, levelId) => setLook({ profileId, levelId })} />
          </div>
          <Needs profile={shown} levelId={look.levelId} />
        </>
      }
      side={
        <>
          <section>
            <h2 className="label">How it goes</h2>
            <ol className="steps">
              <li>You mark {count(skillCount, "skill")}.</li>
              <li>{capital(names.lead)} marks the same skills without seeing yours.</li>
              <li>You open both views together and talk.</li>
              <li>You choose what to work on next.</li>
            </ol>
          </section>
          <Marks profile={profile} />
        </>
      }
      footer={footer}
    />
  );
}

/** What a level asks for, with the targets. They are open to everyone, and only stay away from a mark being chosen. */
function Needs({ profile, levelId }: { profile: Profile; levelId: string }) {
  const level = profile.levels.find((l) => l.id === levelId)!;
  return (
    <section className="needs">
      <h2 className="label">What {/^[AEIOU]/.test(level.name) ? "an" : "a"} {level.name} needs</h2>
      <ul>
        {skillsOf(profile, levelId).map(({ id, name, summary, target }) => (
          <li key={id}>
            <Travels name={id}>
              <b>{name}</b>
            </Travels>
            <span className="needs-target">
              <TargetIcon size={16} />
              <span className="sr-only">Target: </span>
              {profile.scale.marks.find((m) => m.id === target)!.name}
            </span>
            <p>{summary}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PersonName({ name }: { name: string }) {
  return (
    <Travels name="person">
      <span className="person-name">{name}</span>
    </Travels>
  );
}

function WhatToGoBy() {
  return (
    <section>
      <h2 className="label">What to go by</h2>
      <p className="read">Moments you saw yourself. If only one comes to mind, that is enough.</p>
    </section>
  );
}

function ShareLink({ invite }: { invite: Invite }) {
  const [done, setDone] = useState("");
  const address = addressOf({ page: "invite", invite });

  async function share() {
    const url = new URL(address, location.href).href;
    const { person } = invite;
    try {
      // On a phone the system's own menu is the quickest way to a chat with the person.
      if (matchMedia("(pointer: coarse)").matches && navigator.share) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        setDone(`Copied. Send it to ${person}.`);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setDone(`Copy this address: ${url}`);
    }
  }

  return (
    <section>
      <h2 className="label">A link for {invite.person}</h2>
      <p className="hint">It holds both names, the role and the level. Whoever has it can read them.</p>
      <div className="row-of-buttons">
        <button type="button" className="button" onClick={() => void share()}>
          Copy the link
        </button>
        <a className="link" href={address}>
          Mark here as {invite.person}
        </a>
      </div>
      <p role="status">{done}</p>
    </section>
  );
}
