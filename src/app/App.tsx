import { startTransition, useLayoutEffect, useRef } from "react";
import { isHidden, pairOf, reviewDay, type AssessmentRecord, type FocusRecord, type Pair, type Profile, type SavedRecord } from "../core/index.ts";
import "./design/design.css";
import { LockIcon, MarkIcon, MoonIcon, SuperarcIcon, TargetIcon } from "./design/icons.tsx";
import { hasLook } from "./design/looks.ts";
import { focusOf, monthOf, namesOf, otherOf, profileFor, skillsOf, today, waitsFor } from "./review.ts";
import type { Go, Invite, Route } from "./routes.ts";
import { Compare } from "./screens/Compare.tsx";
import { Finished } from "./screens/Finished.tsx";
import { Focus } from "./screens/Focus.tsx";
import { Home } from "./screens/Home.tsx";
import { Mark } from "./screens/Mark.tsx";
import { Saved } from "./screens/Saved.tsx";
import "./screens/screens.css";
import { Start } from "./screens/Start.tsx";
import { useProfiles } from "./useProfiles.ts";
import { useRecords } from "./useRecords.ts";
import { useRoute } from "./useRoute.ts";

const repository = "https://github.com/wrthwhl/superarc";

export function App() {
  const profiles = useProfiles();
  const records = useRecords();
  const [route, go] = useRoute();
  const page = pageOf(route, records.all, profiles);

  // index.html hides the page when the address asks for another one than the one the build wrote into it.
  useLayoutEffect(() => {
    if (page.name === "reading") document.documentElement.dataset.wait = "";
    else delete document.documentElement.dataset.wait;
  }, [page.name]);

  // A new page starts at its top, and a screen reader starts with its heading. Not on the first page, nor for a skill button.
  // It happens together with the page change, so that the focus never moves away from where someone has put it since.
  const place = page.name === "mark" || page.name === "compare" ? `${page.name} ${"skillId" in route && route.skillId}` : page.name;
  const before = useRef<string>(undefined);
  useLayoutEffect(() => {
    if (page.name === "reading") return;
    const [last, wasButton] = [before.current, document.activeElement?.closest(".skill-buttons")];
    before.current = place;
    if (last === undefined || last === place || wasButton) return;
    scrollTo(0, 0);
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  }, [place, page.name]);

  const about = "about" in page ? page.about : page.name === "saved" ? page.record.focus : undefined;
  const profile = about && profileFor(profiles, about);
  const pair = "pair" in page ? page.pair : undefined;
  return (
    <div className="app">
      <Masthead
        context={titleOf(page)}
        targets={profile && <Targets profile={profile} levelId={about.levelId} />}
        views={
          (page.name === "mark" || page.name === "finished" || pair) && (
            <Views now={page.name} pair={pair} focus={pair && focusOf(pair, records.all!)} canChoose={!!profile} go={go} />
          )
        }
      />
      <main>
        {records.problems.length > 0 && (
          <div role="alert" className="problems">
            {records.problems.map((problem) => (
              <p key={problem}>{problem}</p>
            ))}
          </div>
        )}
        {page.name === "home" && <Home {...{ profiles, records, go }} />}
        {page.name === "start" && <Start {...{ profiles, records, go }} about={page.about} by={page.by} date={page.date} own={page.own} />}
        {page.name === "mark" && <Mark {...{ records, go }} record={page.record} skillId={page.skillId} profile={page.profile} />}
        {page.name === "finished" && (
          <Finished {...{ records, go }} record={page.record} profile={profileFor(profiles, page.record.assessment)} />
        )}
        {page.name === "compare" && <Compare key={page.id} {...{ records, go }} {...page} />}
        {page.name === "focus" && <Focus key={page.id} {...{ records, go }} {...page} />}
        {page.name === "saved" && <Saved key={page.record.id} {...page} go={go} canChange={!!page.profile} />}
      </main>
      <footer className="colophon">
        <a href={`${repository}/blob/main/ATTRIBUTION.md`}>Sources and licences</a>
        <a href={repository}>Source code</a>
      </footer>
    </div>
  );
}

type Side = "self" | "lead";
type About = Invite | AssessmentRecord["assessment"];
type Page =
  | { name: "home" | "reading" }
  | { name: "start"; about: About; by: Side; date: string; own: AssessmentRecord | undefined }
  | { name: "mark"; about: About; by: Side; date: string; record: AssessmentRecord; skillId: string; profile: Profile }
  | { name: "finished"; about: About; by: Side; date: string; record: AssessmentRecord }
  | { name: "compare"; about: About; id: string; pair: Pair; skillId: string | undefined; profile: Profile | undefined; opening: boolean }
  | { name: "focus"; about: About; id: string; pair: Pair; profile: Profile }
  | { name: "saved"; record: FocusRecord; pair: Pair | undefined; profile: Profile | undefined };

/** Whose page it is, and when. The pages for after both have finished belong to both. */
function titleOf(page: Page): string | undefined {
  if (page.name === "start" || page.name === "mark" || page.name === "finished") {
    return `${namesOf(page.about)[page.by]} · ${monthOf(page.date)}`;
  }
  if (page.name === "saved" && !page.pair) return `${page.record.focus.person} · ${monthOf(page.record.focus.date)}`;
  if (!("pair" in page) || !page.pair) return undefined;
  const { self, lead } = page.pair;
  return `${self.assessment.person} & ${namesOf(lead.assessment).lead} · ${monthOf(self.assessment.date)}`;
}

/** The page that an address may show. This decides who sees what, so no page has to ask again. */
function pageOf(route: Route, saved: SavedRecord[] | undefined, profiles: Profile[]): Page {
  if (route.page === "home") return { name: "home" };
  if (!saved) return { name: "reading" };

  if (route.page === "invite") {
    const { invite } = route;
    if (!profileFor(profiles, invite)) return { name: "home" };
    // Whoever opens their link again goes on with what they have.
    const own = saved.findLast(
      (r): r is AssessmentRecord =>
        r.type === "assessment" &&
        r.draft === true &&
        r.assessment.by === "self" &&
        r.assessment.person === invite.person &&
        r.assessment.profileId === invite.profileId &&
        r.assessment.levelId === invite.levelId,
    );
    return { name: "start", about: own?.assessment ?? invite, by: "self", date: own?.assessment.date ?? today(), own };
  }

  const record = saved.find((r) => r.id === route.id);
  if (!record) return { name: "home" };
  if (record.type === "focus") {
    const self = saved.find((r): r is AssessmentRecord => r.type === "assessment" && r.id === record.focus.assessments?.self);
    const pair = self && pairOf(self, saved);
    return { name: "saved", record, pair: pair?.lead.id === record.focus.assessments?.lead ? pair : undefined, profile: profileFor(profiles, record.focus) };
  }
  const { assessment } = record;
  const { by, date } = assessment;
  const profile = profileFor(profiles, assessment);
  // The other person's assessment, closed: it leads to one's own marks.
  if (isHidden(record, saved)) {
    return profile ? { name: "start", about: assessment, by: otherOf[by], date: reviewDay(assessment, today()), own: undefined } : { name: "home" };
  }
  const pair = pairOf(record, saved);
  if (pair) {
    const focus = focusOf(pair, saved);
    // What came in a file stays as the two agreed on it.
    if (route.page === "focus" && focus?.received) return pageOf({ page: "start", id: focus.id }, saved, profiles);
    if (route.page === "focus" && profile) return { name: "focus", about: assessment, id: record.id, pair, profile };
    const skillId = route.page === "compare" ? route.skillId : undefined;
    return { name: "compare", about: assessment, id: record.id, pair, skillId, profile, opening: route.page === "finished" && !!route.now };
  }
  if (!record.draft) {
    // Both use this browser, and the other person is still marking: the Back button must not lead them here.
    const next = waitsFor(record, saved);
    if (next && !(route.page === "finished" && route.now)) return pageOf({ page: "start", id: next.id }, saved, profiles);
    return { name: "finished", about: assessment, by, date, record };
  }
  if (!profile) return { name: "home" };
  if (route.page === "mark" && skillsOf(profile, assessment.levelId).some((s) => s.id === route.skillId)) {
    return { name: "mark", about: assessment, by, date, record, skillId: route.skillId, profile };
  }
  return { name: "start", about: assessment, by, date, own: record };
}

function Masthead({ context, views, targets }: { context: string | undefined; views: React.ReactNode; targets: React.ReactNode }) {
  return (
    <header className="masthead">
      <a className="brand" href="#" aria-label="Superarc, all reviews">
        <span className="brand-sign">
          <SuperarcIcon />
        </span>
        <span>
          <b>Superarc</b>
          {context && <span className="brand-context">{context}</span>}
        </span>
      </a>
      {views}
      <div className="masthead-buttons">
        {targets}
        <button type="button" className="button button-round" aria-label="Switch between light and dark" onClick={switchTheme}>
          <MoonIcon />
        </button>
      </div>
    </header>
  );
}

/** The three parts of a review. Comparing opens once both have finished, and then marking is over. */
function Views({ now, pair, focus, canChoose, go }: { now: Page["name"]; pair: Pair | undefined; focus: FocusRecord | undefined; canChoose: boolean; go: Go }) {
  const id = pair?.self.id;
  const views = [
    { name: "Mark", isNow: !pair },
    { name: "Compare", isNow: now === "compare", to: id && ({ page: "compare", id } as const) },
    {
      name: "Focus",
      isNow: now === "focus" || now === "saved",
      to: focus ? ({ page: "start", id: focus.id } as const) : canChoose && id && ({ page: "focus", id } as const),
    },
  ];
  return (
    <nav className="views" aria-label="Parts of this review">
      {views.map(({ name, isNow, to }) => (
        <button
          key={name}
          type="button"
          aria-current={isNow ? "page" : undefined}
          disabled={!isNow && !to}
          onClick={() => !isNow && to && startTransition(() => go(to))}
        >
          {name === "Compare" && !pair && <LockIcon size={15} />}
          {name}
        </button>
      ))}
    </nav>
  );
}

function switchTheme() {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  localStorage.setItem("superarc:theme", root.dataset.theme); // index.html reads it before anything is painted
}

/** Open to everyone at any time. The marking screen itself shows a target only once a mark is chosen. */
function Targets({ profile, levelId }: { profile: Profile; levelId: string }) {
  return (
    <>
      <button type="button" className="button" popoverTarget="targets">
        <TargetIcon />
        Targets
      </button>
      <div id="targets" popover="auto" className="dialog" role="dialog" aria-labelledby="targets-title">
        <h2 id="targets-title">{profile.levels.find((l) => l.id === levelId)!.name} targets</h2>
        <p>{profile.name}. They are the same for everyone at this level, and a target never limits a mark.</p>
        <ul className="targets">
          {skillsOf(profile, levelId).map(({ id, name, target }) => (
            <li key={id}>
              <span>{name}</span>
              <b>
                {hasLook(target) && <MarkIcon id={target} size={18} />}
                {profile.scale.marks.find((m) => m.id === target)!.name}
              </b>
            </li>
          ))}
        </ul>
        <button type="button" className="button button-primary" popoverTarget="targets" popoverTargetAction="hide">
          Close
        </button>
      </div>
    </>
  );
}
