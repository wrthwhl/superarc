# Superarc

A design for a tool that helps a team grow through competency-based feedback. The name is a working name. This is a design draft: there is no code yet.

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
| Assessment | One person, one date, a mark per skill, optional behaviour flags and notes |
| Proficiency scale | The ordered marks used to rate a skill. Version 1 uses the four stages of competence: unconscious incompetence, conscious incompetence, conscious competence, unconscious competence. The number and wording of marks can change |

## Flow

1. Pick a profile for a team member.
2. Both the person and the lead assess.
3. Compare the two. The differences set the agenda for the conversation.
4. Agree on one to three focus skills.
5. Review them at the next assessment.

**Cadence:** on demand, with quarterly as the usual goal. Full and light assessments alternate, adjusted to what each person needs. A light one covers only the focus skills.

## Rating

The mark is rated per skill. Behaviours say what the skill means at each level. A person may flag single behaviours as a strength or a focus, where it matters. Rating every behaviour would be too much work.

A target is what a profile expects at a level. It does not limit the rating. Any person can get any mark on any skill at any level, and the assessment shows the gap to the target.

Example: domain Software delivery, skill Code review.

| Behaviour | Applies from |
|---|---|
| Reviews the design and every assigned line of a change, not only its style | All levels |
| Approves a change once it clearly improves the codebase, without holding it for perfection | All levels |
| Explains the reason behind each requested change | All levels |
| Labels comments by severity, such as required, optional or nit | All levels |
| Checks that tests cover the changed behaviour and are well designed | All levels |
| Responds to review requests within the team's agreed time | All levels |
| Flags unnecessary complexity and features built for needs that may never arrive | Mid and up |
| Spots failure cases that the author did not consider | Mid and up |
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

## Catalogue files

The catalogue is written in [Pkl](https://pkl-lang.org), a typed configuration language, and checked when it is built.

* `catalogue/Catalogue.pkl` is the schema.
* `catalogue/scales.pkl` holds the proficiency scale. Each scale has an id and a version.
* `catalogue/skills.pkl` defines skills once. Several profiles can require the same skill.
* `catalogue/profiles/` has one file per profile: its levels, its scale, and a target mark per skill and level.
* `docs/profiles/` holds the generated Markdown. Do not edit it.

The build rejects a missing target, a target for an unknown level, a target that is not a mark of the profile's scale, and a behaviour that applies from a level the profile does not have. It lists every problem at once, with the profile, skill and level.

The example profiles describe an invented team. Their skills and behaviours are written in our own words from public sources, each listed on the skill and credited in [ATTRIBUTION.md](ATTRIBUTION.md). The sources do not endorse Superarc, and none of them defines the levels or the target marks.

To rebuild, install Pkl and run `catalogue/build.sh`.

On every pull request, a check rebuilds the catalogue and fails if `docs/profiles/` does not match the result.

## To review later

* Whether a behaviour should carry its own mark and remark, for example where the mark for a behaviour differs from the mark for its skill.
* Mapping skills to ESCO.
