# Superarc

A design for a tool that helps a team grow through competency-based feedback. The name is a working name. A person and their lead can already go through a whole review: each marks all skills alone, then they compare both views and agree on what to work on. The view of someone's growth over many reviews and the light assessment come next. See [Marking](#marking), [Comparing](#comparing) and [Code](#code).

The name stands for the aim: growth that compounds, because each round of feedback builds on the last.

## Problem

Feedback differs from lead to lead. It is often vague, and it is rarely tied to a shared idea of what a role needs. People then cannot tell what to work on.

## Idea

A shared catalogue of competencies, a profile per role and level, and regular assessments with notes. History shows how each person develops.

## Core concepts

| Concept | Meaning |
|---|---|
| Domain | A broad area that groups skills |
| Skill | A named ability within a domain |
| Behaviour | Something observable that shows a skill, from a given level up |
| Profile | What a role needs: basic requirements plus level-specific ones, each with a target mark |
| Assessment | One person at one profile and level, one date, a mark and at most one note per skill, and optionally single behaviours picked out as a strength, a focus or with a mark of their own |
| Focus skill | One of one to three skills to work on next: the skill, the behaviours to work on and one first step |
| Proficiency scale | The ordered marks used to rate a skill. Version 1 has four: Unaware, Aware, Deliberate and Intuitive. They are based on the four stages of competence, but describe the moments when a behaviour mattered, not a lasting state of the person. With the first two the behaviour was not shown, with the last two it was. The number and wording of marks can change |

## Flow

1. Pick a profile for a team member.
2. Both the person and the lead assess.
3. Compare the two. The differences set the agenda for the conversation.
4. Agree on one to three focus skills, each with the behaviours to work on and one first step.
5. Review them at the next assessment.

**Cadence:** on demand, with quarterly as the usual goal. Full and light assessments alternate, adjusted to what each person needs. A light one covers only the focus skills.

## Rating

The mark is rated per skill. Behaviours say what the skill means at each level. Where it matters, someone can pick out a single behaviour as a strength or a focus, or give it a mark of its own if it differs from the skill's. Rating every behaviour would be too much work.

A target is what a profile expects at a level. It does not limit the rating. Any person can get any mark on any skill at any level, and the assessment shows the gap to the target.

Example: domain Software delivery, skill Code review.

| Behaviour | Applies from |
|---|---|
| Reads all the code they were asked to review and judges its design, not only its style | All levels |
| Does not hold up a change over minor flaws once it leaves the code better than before | All levels |
| Explains the reason behind each requested change | All levels |
| Makes clear which comments must be resolved before merging and which are only suggestions | All levels |
| Checks that tests cover the changed behaviour and are well designed | All levels |
| Responds to review requests within the team's agreed time | All levels |
| Flags unnecessary complexity and features built for needs that may never arrive | Medior and up |
| Spots failure cases that the author did not consider | Medior and up |
| Uses reviews to coach authors and to point to the team's standards | Senior and up |

The generated profiles in [`docs/profiles/`](docs/profiles/) show this with targets per level.

## Ontology

Domain, skill and behaviour form a tree. The ontology adds the relationships:

* A role at a level requires a skill at a target mark.
* A behaviour demonstrates one or more skills.
* A skill builds on, or relates to, other skills.
* A note is evidence for a behaviour.
* A skill can be shared across profiles.

It must answer these questions, and models only what they need:

1. What does this role at this level require?
2. What separates this person from the next level?
3. Which skills should they build first?
4. Which skills would open a move to another role?
5. What evidence supports this rating?
6. Which skills do two profiles share?

It lives as plain files in the repo, with no graph database. The agent may link a note only to a behaviour that exists, so its links can be tested. A mapping to ESCO, the EU's skills classification, comes after version 1.

## Where the agent helps

* Links rough notes to behaviours.
* Flags a rating with no evidence behind it.
* Points out vague or one-sided wording.
* Drafts talking points for the conversation.

**It never rates, ranks or compares people.** This is a design rule and a main topic of the write-up. The EU AI Act treats AI that evaluates employees as high-risk.

## Trust

* Every agent statement cites the note it came from.
* A test set measures wrong links, missed vagueness and invented claims. The scores are published.
* Notes are untrusted input. The agent has no tools that write or send.

## Version 1

* Web app in TypeScript and React.
* Data stays in the browser. Export and import as a file. No accounts, no server database.
* A small ontology written from scratch and an invented team. Two profiles: software engineer and data scientist.
* The full assessment flow works without AI.
* One agent feature first: flag ratings that lack evidence.
* AI is optional. It says clearly that notes are sent to a model provider. The public demo shows recorded results.

**Not in version 1:** multiple users, sign-in, HR system integrations, reminders, pay or promotion features.

## Code

`src/core/` is plain TypeScript with no user interface. It never reads Pkl, only the generated JSON. It is type-checked without browser or Node types, so using either in it fails the check.

* `parseProfile` and `parseAssessment` check data from a file and list every problem at once.
* `compareAssessments` gives the difference per skill between a person's own assessment and their lead's. It refuses two different people.
* `gapToTarget` gives the steps from each mark to the target of a level. A mark above the target stays as it is.
* `isHidden` says whether an assessment from the other person must stay hidden for now, `pairOf` finds both sides of a review once both are open, and `earlierPairs` the person's reviews before it.
* `setMark`, `setNote`, `pick` and `finish` are everything that can happen to an assessment while someone marks. Each returns a changed copy.
* `localizeProfile` gives a profile with the names for a reader's language. See [Catalogue files](#catalogue-files).
* `writeFile`, `readFile` and `importFile` handle the export files. See [Saved data](#saved-data).

An assessment stores mark ids with the id and version of their scale, so it stays readable when the scale changes. Marks from different versions are never mixed. A picked behaviour stores the skill and behaviour id, plus the behaviour's text as it read on the day. Rewording a behaviour therefore never breaks it, and it still shows what was judged.

`src/app/` is the web app: React on top of the core, built with [Vite](https://vite.dev). The build includes every profile in `docs/profiles/`, checks each one with the core, and leaves out what no screen shows, such as the sources. The app has no server, and a browser test fails if the page contacts any other host. `App.tsx` decides which page an address may show, and `review.ts` holds what the pages know about a review. The pages are in `src/app/screens/`.

With Node 22.18 or later, run `npm install`, then:

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app and updates it as you edit |
| `npm run check` | Checks the types |
| `npm test` | Tests the core, and the parts of the app that need no browser |
| `npm run test:browser` | Builds the app and tests that build in Chromium, Firefox and WebKit. Run `npx playwright install` once before |
| `npm run test:speed` | Builds the app and tests that build against the [speed budget](#speed-and-browsers), in Chromium |

A check runs the last four on every pull request. After a merge to `main`, the build that passed them is published to GitHub Pages.

## Marking

![The marking screens on a computer](docs/design/assessment-desktop.webp)

[The same on a phone](docs/design/assessment-phone.webp)

A lead sets up a review and sends the person a link. Each marks alone. After the last skill the button says "Finish", and nothing of the other side shows before that.

| Decision | Why |
|---|---|
| The lead sets role and level. The person can look at others, and nothing is saved | One of the two has to decide what the review is measured by |
| No earlier marks or comments on the marking screen | They would pull the new mark towards the old one |
| The target shows only once a mark is chosen | So that it does not steer the choice. The full list is open to everyone behind "Targets" |
| Behaviours are always in view, above the note | They are what a mark is measured against |
| Finishing is a step of its own, and until then the assessment is a draft | A mark that was only tried out must not reach the other person, or open their marks |
| "Finish" waits until every skill has a mark | Both sides need the same skills to compare |
| Before both views open, the app asks. Afterwards neither can change | The two first views are where the conversation starts, so they must not adapt to each other |

**Role and level travel in the link,** together with both names. They stand behind the `#`, a part that browsers never send to a server. Whoever has the link can read them.

**Not settled yet, and easy to change:**

* *A mark of its own for a single behaviour.* It is optional, never counts towards the skill's mark, and rests when both are the same. The other side of it: a second kind of mark to explain. To remove it, take "Differs" out of `BehaviourList.tsx`.
* *A comment on a picked behaviour,* next to the one note per skill. It is offered only once something is picked.
* *What goes into the file for the other person.* Marks, strengths and focuses always do, and written words only when ticked. `withOnly` in the core decides it.
* *What a mark is measured against:* the behaviours at the person's level today. `skillsOf` in `review.ts` is the one place that decides it.

**When both use one browser,** they take turns. Whoever finishes first is closed to the other, also with the Back button. Someone who wants to look will find a way, for example in a backup. The app keeps honest people from seeing something by accident.

## Comparing

![The comparison and the focus skills on a computer](docs/design/comparison-desktop.webp)

[The same on a phone](docs/design/comparison-phone.webp)

Once both views are open, the two look at them together, at one screen. The skill they see most differently comes first. After the conversation they choose one to three focus skills, and the other person gets a file with the result.

| Decision | Why |
|---|---|
| Differences come first, the largest at the top | They are the reason to talk. Skills with the same view are still there, one tap away |
| Both first marks stay as they are. There is no field for a mark the two agree on | An agreed mark would replace two honest views by one that was negotiated |
| The cards are neutral, and the colour of a mark appears only in its badge | A whole card in a mark's colour looks like a verdict on the person |
| Nobody is red or green, and the text takes no side | Neither view is the right one |
| Earlier marks, notes and picked behaviours show here, and not while marking | Here they help to see what came up again. While marking they would pull the new mark towards the old one |
| The notes of earlier reviews are folded away under "Over time" | The conversation is about now |
| A focus skill needs a first step and at least one behaviour | Without them it is a wish, and there is nothing to look at in the next review |
| What someone picked out as a focus is already ticked | It has just been the topic |
| If time ran out, one date can be set for the skills that are left | More would be a calendar. It shows on the result and in the list, and nobody gets a reminder |

**What each of the two sees.** Once both views are open, everything in them is, including the notes. The question before opening says so. There is one exception: with two browsers, words that the person did not tick for the hand-over never reach their lead. They show only in that person's own browser, and the app says so when it saves the result. A lead's words go into the person's file as a whole, because the two have read them together.

**Not settled yet, and easy to change:**

* *Who may open the full page "Over time", and when.* It does not exist yet. The comparison shows one skill at a time, for up to four earlier reviews. `earlierPairs` in the core decides which reviews count, `OverTime.tsx` how many show.
* *Whether marks on single behaviours stay for good.* They show in three places here: in the card, as a sign on the skill's button, and in `OverTime.tsx`.
* *Marking again after the conversation* waits for a server. With files, it would mean sending two more.


## Speed and browsers

Every pull request is tested in Chromium, Firefox and WebKit, the engine behind Safari. WebKit on a Linux test machine is close to Safari but not the same, so try the app in real Safari now and then. A few tests run in Chromium only, and say why: for example, only Chrome and Edge have a dialog for saving a file directly.

The check also fails when the app goes over this budget:

| Measure | Slow phone: limit | measured | Modern device: limit | measured |
|---|---|---|---|---|
| Main content of the first page visible | 800 ms | 720 to 740 ms | 220 ms | 180 to 200 ms |
| Controls of the first page work | 1,550 ms | 1,410 to 1,470 ms | 340 ms | 310 to 320 ms |
| A skill, opened by its address | 1,650 ms | 1,500 to 1,560 ms | 360 ms | 320 to 350 ms |
| A comparison, opened by its address | 1,650 ms | 1,540 to 1,580 ms | 360 ms | 330 to 340 ms |
| Response to a key press while marking | 48 ms | 32 to 40 ms | 24 ms | 16 ms |
| Response to a tap while marking | 100 ms | 72 to 80 ms | 48 ms | 40 ms |
| Response to a tap on the comparison and the focus skills | 100 ms | 64 to 80 ms | 48 ms | 32 to 40 ms |
| Layout shift score while loading | 0.002 | below 0.001 | 0.002 | below 0.001 |
| Compressed script on first load | 106 kB | 106 kB | 106 kB | 106 kB |

Measured on 29 December 2026, in two runs on GitHub's machines. The comparison was measured in a cloud container with similar speed. For comparison, Google calls a page good when the main content is visible within [2.5 s](https://web.dev/articles/defining-core-web-vitals-thresholds), it responds within 200 ms and its layout shift stays below 0.1.

The limits are a little above what is measured, so that they catch a small step back and not only a large one. Lower them whenever the app gets faster.

**What moved with the marking screens, on 29 December 2026.** The script grew by 14 kB, because the app now holds its real screens and the design system. The first page still keeps its old limits. Taps and keys used to be measured on a checkbox. Now they are measured where people spend their time: choosing a mark, picking a behaviour, writing a note and changing the skill. That is more work per tap, so those limits had to rise, on the modern device only for keys and by one step of the browser's clock, 8 ms. A tap during a page change takes two frames more. The test waits until the movement has ended. The limit for layout shift went from 0.001 to 0.002, because the app now loads typefaces.

**What moved with the comparison, on the same day.** The script grew by 5 kB, for the comparison, the earlier reviews, the focus skills and the result. It would have been more, but the build now checks the catalogue, so the browser does not have to, and leaves out what no screen shows. No limit for time had to rise.

* **Both devices are simulated.** The slow phone has a processor slowed down four times and a slow 4G connection, the modern device has the full speed of the test machine and a fast 4G connection. The [numbers are Lighthouse's](https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/models/trace/lantern/simulation/Constants.ts). Times are the middle one of five loads.
* **A tap has a floor of 32 ms** in the test browser, also where the app does nothing at all. So the limit for taps is one or two frames above that, and the one for keys shows best how fast the app itself is.
* **Loading is tested four times:** with nothing saved, with saved data, going on with a skill, and opening a comparison. Saved data is read after the page has started, so it can push content around. The page therefore remembers how many reviews there were and keeps their place free. A skill or a comparison cannot be in the HTML file, so it shows up only once the script has run, and has a limit of its own.
* **The build writes the page into the HTML file.** The content is there before any script has run. React takes the page over later. Until then, whatever would be lost is disabled: choosing a role or level, and opening a file. A name typed that early is kept. This helps only what is the same for everyone: whatever depends on saved data still waits for the script, which is why "Controls work" has a limit of its own.
* **The script and the styles are in the HTML file too,** the script after the content, which saves the round trip of asking for them. The build stops if either no longer fits into one file.
* **What is left is mostly React,** 67 of the 106 kB. The data checks use the small edition of [Zod](https://zod.dev/packages/mini), which saves 15 kB.
* **Movement has limits too,** for the longest frame, in `e2e/frames.spec.ts`. These tests also run alone, because a busy machine drops frames of its own.

The budget is at the top of `e2e/speed.spec.ts`.

## Saved data

Everything a person saves stays in their browser, in IndexedDB. A record is one assessment or one set of focus skills, under a random id. Both people's assessments are kept as separate records.

**Two export files.** They have the same format and differ in who they are for:

| File | For | Holds |
|---|---|---|
| Backup | Oneself | Every record in this browser |
| Hand-over | The other person | One finished assessment: its marks, strengths, focuses and behaviours that differ. Written words only if the sender ticks them, one by one. After the conversation, both assessments and the focus skills |

With a single file, someone could hand over all their data without noticing. No words are ticked at the start. When a note stays out, so does the wording of a skill that only this note mentioned.

**Records explain themselves.** Each one carries the wording of its profile, levels, marks, skills and behaviours as it read when the record was saved. The catalogue will change, and a mark means little without the words it was chosen by. Targets are not part of it.

The files are JSON:

| Field | Content |
|---|---|
| `format` | Always `superarc` |
| `version` | Version of the file format, now 3. Older files still open. Version 2 lacked these three fields of focus skills. In version 1, a flag becomes a picked behaviour. What an earlier version of the app saved is converted in the same way |
| `kind` | `backup` or `hand-over` |
| `exportedAt` | Date and time in UTC |
| `records` | A list. Each has an `id`, a `type`, an `assessment` or a `focus`, and its `wording`. `draft` marks an assessment that is not finished. A backup can hold one, a hand-over cannot. Focus skills name the two `assessments` they came from, the time of the last change in `changedAt`, and can have a `followUp` date |

**An import never replaces what someone wrote in this browser.** It adds what is new and names the records that are already there with other content. A hand-over can hold fewer notes than the original, so replacing could delete some. Someone's own assessment that comes back with the result, and only lacks words they kept, counts as already there. What came from the other person is replaced only by a later file with more words, or by focus skills that the two changed afterwards (`changedAt`). To take the file's version, delete the saved record first. A file with any problem is refused as a whole.

**The other person's marks stay hidden until you have finished too,** so that neither of you influences the other. The page says that a received assessment is there and which skills it marks. It shows no marks, picked behaviours or notes, because those hint at the marks.

* An assessment counts as received when it came in a hand-over. The record keeps this as `received`, also in a backup.
* It opens as a whole, once there is a finished assessment by the other side for the same person, profile and level that marks all the same skills. Opening skill by skill would show how strict the other person is while skills are still left to mark.
* The two may be dated up to 30 days apart, so that last quarter's assessment does not open this quarter's. An answer to a file that waited for longer gets the last day that still fits.
* This works in both directions: for a lead who receives the person's marks, and for a person who receives the lead's.

**What this does not protect:**

* Files are not encrypted. Anyone who has one can read it, also outside the app and before marking. A backup includes hidden marks too.
* Anyone who uses the same browser profile can see what is saved there.
* People are told apart by their name only. A lead of two people called Robin has to give them different names, or the earlier reviews of one show up with the other.
* Browsers may delete a site's data to free space or after a long time without a visit. Once there is something to keep, the app asks the browser to keep the data, and it shows the answer and the date of the last backup. A browser may refuse.

**Changes are saved while you mark,** a moment after the last one. IndexedDB takes a little time, and a page that closes does not get it. So whatever is still on its way then goes into `localStorage`, which is instant, and is saved on the next visit.

Storage sits behind one interface, `RecordStore` in `src/core/store.ts`, with three methods: list, save and remove. The browser version is `src/app/browserStore.ts`. A server can replace it without a change to the core or the file format.

A browser test exports a backup, imports it into an empty browser and checks that every record is the same.

## Design system

`src/app/design/` holds the look of the app as code. `design.html` shows every part on one page, for people who work on the design: run `npm run dev` and open `/design.html`.

![The mark control on a computer, light and dark](docs/design/mark-control-desktop.webp)

* **Marks sit on an S-curve.** The line starts as faint dots and grows into a firm line between Aware and Deliberate, which is where a behaviour goes from not shown to shown.
* **Each marker on the line is the symbol of its mark.** Its name stands beside it, and the chosen one grows large.
* **The line answers to the pointer.** It swells where the pointer is nearest. Close to a mark it glides there, opens into a ring around the symbol and says what the mark means. A click anywhere near the mark chooses it. On a touch screen, tap a mark or run a finger along the line and let go.
* **The target is a flag planted on the line.** It appears only after a mark is chosen, so that it does not steer the choice. Its label stands next to the flag.
* **Each person has a colour, a shape and a letter:** petrol in a circle, mauve in a diamond. Some colour-blind people cannot tell the two colours apart, so always show all three.
* `tokens.css` holds every colour, typeface, size and duration, with the light and dark value of a colour side by side. Start there to change the look.
* `MarkControl.tsx` and `mark-control.css` are the control. `swell.ts` draws the swelling line, and the numbers at its top set how it feels. Names and phrases come from the catalogue. The names have to stay short, and a browser test fails if one covers the line or another name.
* `CompareCurve.tsx` puts two people on the same line. It draws the way between them in both colours, and small tags show where each stood last time. From skill to skill, their badges walk along the line.
* `BehaviourList.tsx` lists the behaviours. Each has two quiet buttons, because most stay untouched: a pin for a strength or a focus, and "Differs" for a mark of its own.
* `transitions.tsx` moves what two pages share, such as a name, a skill or the main button, from its old place to its new one.
* `components.tsx` and `components.css` hold the rest: the stage in the colours of a mark, labels, badges, buttons and the row of skills.

The marks are real radio buttons, so keyboard, screen readers and voice control work without extra code. Only the up and down arrows are changed, because up has to lead to the higher mark. With reduced motion switched on in the system, nothing moves, and the ring appears at once.

**The browser does the layout and most of the movement.** CSS computes the curve with its own `exp()` function, so the chosen point travels along the line without any script. The light and dark colours and the layout by available width are also plain CSS. Only the swelling line needs JavaScript, and it measures the curve only while it moves. The browser tests check that no name covers the line and no explanation covers a name at four widths, also for every combination of two people's marks now and last time, that contrast is high enough on every stage in both themes, and that the colour change, the swelling line and the two people walking along it miss no frame, or at most one in a row on a processor slowed down four times.

**Lines stay where they are when the typefaces arrive.** Until then, fonts that most systems have stand in, stretched in `fonts.css` to the same width and height.

The fonts are served with the app and credited in [ATTRIBUTION.md](ATTRIBUTION.md#fonts).

## Catalogue files

The catalogue is written in [Pkl](https://pkl-lang.org), a typed configuration language, and checked when it is built.

* `catalogue/Catalogue.pkl` is the schema.
* `catalogue/scales.pkl` holds the proficiency scale. Each scale has an id and a version.
* `catalogue/levels.pkl` holds the levels that several profiles use.
* `catalogue/skills.pkl` defines skills once, with their behaviours and the skills they build on. Several profiles can require the same skill.
* `catalogue/profiles/` has one file per profile: its levels, its scale, and a target mark per skill and level.
* `docs/profiles/` holds each profile as generated Markdown for people and JSON for the code. Do not edit them.

The build rejects a missing target, a target for an unknown level, a target that is not a mark of the profile's scale, a behaviour that applies from a level the profile does not have, a behaviour id used twice in a skill, and a skill that builds on itself, also through other skills. It lists every problem at once, with the profile, skill and level.

**Behaviour ids are permanent.** Saved assessments point to them. Reword a behaviour freely and keep its id, even if the id no longer echoes the text. If the meaning changes, add a behaviour with a new id. Never reuse an old id. The ids are short words, not numbers, so that a saved file is readable and nobody renumbers them when the order changes. No check catches a renamed id yet, so look for one in review.

**Skills can build on other skills.** `foundations` in `skills.pkl` names them, and the JSON lists them as `buildsOn`. A profile need not include them. The links are a first draft, based on what the behaviours ask for: judging the tests in a review, for example, takes testing skill.

**A name can differ by locale.** Every name has one default. A level can add others in `nameByLocale`, next to the name they replace. "Medior" is the default, and readers with American or British English see "Mid-level", because the word is little known there. The words are in `catalogue/levels.pkl`.

* **The reader's first language decides.** The app takes it from the browser and looks for the language and region (`en-GB`), then the language alone (`en`), then the default. It ignores further languages: someone with Dutch first and American English second should see "Medior", since the default is a good name and not a missing translation. This is the language of the browser, not the place, so an American English browser in Amsterdam shows "Mid-level".
* **Logic uses ids only.** `localizeProfile` replaces the names before anything is shown. A saved record keeps the name its author read, like the rest of its wording, so the other person may see that word instead of their own.
* **The generated Markdown shows the default,** because a file has no reader's locale. The JSON holds all names.

Why this form: the default stays a plain `name`, so code and files that know nothing of locales keep working. Translation files per language would suit a fully translated catalogue, but separate a word from its alternatives. A translation library would add weight to every visit for a lookup that `Intl.Locale` nearly does alone. Another text, such as a mark's meaning, can get the same treatment with a field like `meaningByLocale`, added in the schema, the core's check and `localizeProfile`.

The example profiles describe an invented team. Their skills and behaviours are written in our own words from public sources, each listed on the skill and credited in [ATTRIBUTION.md](ATTRIBUTION.md). The sources do not endorse Superarc, and none of them defines the levels, the target marks or the links between skills.

To rebuild, install Pkl and run `catalogue/build.sh`.

On every pull request, a check rebuilds the catalogue and fails if `docs/profiles/` does not match the result.

## Evidence test cases

The first agent feature flags a mark that its note does not support. To test it, `evals/evidence/cases.json` holds 40 cases. Each has a profile, a level, a skill, a mark, who wrote the note, and the note. All people and notes are invented.

* Claude wrote the cases. Marco labels each one without knowing what Claude had in mind. Otherwise the test would only measure whether Claude agrees with itself. So the file holds no expected answers, and a test refuses extra fields.
* There are three possible answers. The first plan had only "supported" and "not supported". While labelling the first cases, Marco found notes that show the behaviour but not whether it was Deliberate or Intuitive, and neither answer fits those. The check has to tell the same three apart:

  | Label | Meaning |
  |---|---|
  | `supports` | The note gives a reason to believe this mark |
  | `mark-unclear` | The note shows the behaviour, but not which mark fits. For the two lower marks, it shows that the behaviour was missing, but not whether the person noticed |
  | `no-support` | The note does neither |

* A mark is measured against the behaviours expected at the person's level. This is an assumption, not a decision yet, and the file states it as `measuredAgainst`. The behaviours are not copied into the cases. They come from the catalogue, by profile, level and skill.
* Ten cases will be used to tune the prompt. The other 30 are scored only at the end.

## To review later

* Whether marks and comments on single behaviours earn their place, once people have used them. See [Marking](#marking).
* Who may open the full "Over time" page, and when. See [Comparing](#comparing).
* Whether to tell a lead, before they write, that their notes open to the person.
* Mapping skills to ESCO.
