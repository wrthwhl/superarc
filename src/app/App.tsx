// A placeholder without any styling. It proves that the catalogue, the core and the build fit together.
// The real screens replace it once a design is chosen.
import { useState } from "react";
import type { Profile } from "../core/index.ts";
import { profiles } from "./catalogue.ts";
import { SavedData } from "./SavedData.tsx";

const repository = "https://github.com/wrthwhl/superarc";

export function App() {
  const [ready, setReady] = useState(false);

  return (
    <main>
      <h1>Superarc</h1>
      <p>
        Competency-based feedback that helps a team grow. This is an early version without a design. It shows
        the example profiles, and can back up, hand over and import saved data. There are no screens to assess with yet.
      </p>
      <SavedData onReady={() => setReady(true)} />
      {ready && (
        <>
          {profiles.map((profile) => (
            <ProfileSection key={profile.id} profile={profile} />
          ))}
          <p>
            <a href={`${repository}/blob/main/ATTRIBUTION.md`}>Sources and licences</a>
          </p>
          <p>
            <a href={repository}>Source code</a>
          </p>
        </>
      )}
    </main>
  );
}

function ProfileSection({ profile }: { profile: Profile }) {
  const markNames = new Map(profile.scale.marks.map((m) => [m.id, m.name]));
  const levelNames = new Map(profile.levels.map((l) => [l.id, l.name]));

  return (
    <section aria-labelledby={profile.id}>
      <h2 id={profile.id}>{profile.name}</h2>
      {profile.note && <p>{profile.note}</p>}
      {profile.requirements.map(({ skill, targets }) => (
        <article key={skill.id}>
          <h3>{skill.name}</h3>
          <p>{skill.summary}</p>
          <h4>Targets</h4>
          <ul>
            {profile.levels.map((level) => (
              <li key={level.id}>
                {level.name}: {markNames.get(targets[level.id]!)}
              </li>
            ))}
          </ul>
          <h4>Behaviours</h4>
          <ul>
            {skill.behaviours.map((behaviour) => (
              <li key={behaviour.id}>
                {behaviour.text}
                {behaviour.fromLevel && ` (from ${levelNames.get(behaviour.fromLevel)})`}
              </li>
            ))}
          </ul>
          <h4>Sources</h4>
          <ul>
            {skill.sources.map((source) => (
              <li key={source.url}>
                <a href={source.url}>{source.name}</a> ({source.licence})
              </li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
}
