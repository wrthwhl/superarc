import { startTransition, useRef, useState, type FormEvent } from "react";
import { behavioursAt, focusRecord, type Focus as Chosen, type FocusRecord, type Pair, type Profile } from "../../core/index.ts";
import { PersonBadge } from "../design/components.tsx";
import { MarkIcon } from "../design/icons.tsx";
import { hasLook } from "../design/looks.ts";
import { Travels } from "../design/transitions.tsx";
import { capital, comparedSkills, count, focusDraftKey, focusOf, namesOf, today } from "../review.ts";
import type { Go } from "../routes.ts";
import type { Records } from "../useRecords.ts";
import { MainButton, Page } from "./parts.tsx";

const most = 3;
const sides = ["self", "lead"] as const;

interface Plan {
  behaviourIds: string[];
  firstStep: string;
}
interface Draft {
  /** In the order they were chosen */
  skillIds: string[];
  /** Also of a skill that is no longer chosen, in case it comes back */
  plans: Record<string, Plan>;
  followUp: string;
  /** When the saved focus skills that this changes were saved. Once they have changed since, the draft is outdated. */
  since: string | undefined;
}

/** After the conversation, the two choose together what the person works on: one to three skills. */
export function Focus({ pair, profile, records, go, id }: { pair: Pair; profile: Profile; records: Records; go: Go; id: string }) {
  const { person, levelId, profileId } = pair.self.assessment;
  const names = namesOf({ person, lead: pair.lead.assessment.lead ?? pair.self.assessment.lead });
  const saved = focusOf(pair, records.all ?? []);
  const key = focusDraftKey(pair.self.id);
  const [draft, setDraft] = useState(() => readDraft(key, saved) ?? draftFrom(saved));
  /** What is missing, once someone has tried to save. By the id of the field */
  const [missing, setMissing] = useState<{ field: string; says: string }>();
  const form = useRef<HTMLFormElement>(null);
  const compared = comparedSkills(pair, profile);
  // Any skill can be a focus, also one where both agree. So this is the order of the profile, and not of the differences.
  const skills = profile.requirements.flatMap(({ skill }) => {
    const marks = compared.find((s) => s.id === skill.id);
    return marks ? { ...skill, marks } : [];
  });
  const { followUp } = draft;
  const skillIds = draft.skillIds.filter((id) => draft.plans[id] && skills.some((s) => s.id === id));
  /** Without behaviours that have left the catalogue: they could neither be seen nor saved */
  const plans = Object.fromEntries(
    skills.flatMap(({ id, behaviours }) => {
      const plan = draft.plans[id];
      return plan ? [[id, { ...plan, behaviourIds: plan.behaviourIds.filter((b) => behaviours.some((x) => x.id === b)) }]] : [];
    }),
  );
  const areDifferent = compared.some((s) => !s.isSame || s.differs);
  const date = saved?.focus.date ?? today();

  function change(next: Partial<Draft>) {
    const changed = { ...draft, ...next };
    setDraft(changed);
    setMissing(undefined);
    localStorage.setItem(key, JSON.stringify(changed));
  }
  const setPlan = (skillId: string, plan: Partial<Plan>) =>
    change({ plans: { ...plans, [skillId]: { ...plans[skillId]!, ...plan } } });
  /** Behaviours that one of the two picked out as a focus are already ticked. */
  const newPlan = (skillId: string): Plan => ({
    behaviourIds: [
      ...new Set(
        sides.flatMap((side) =>
          pair[side].assessment.behaviours.flatMap((b) => (b.skillId === skillId && b.flag === "focus" ? b.behaviourId : [])),
        ),
      ),
    ],
    firstStep: "",
  });

  function save(event: FormEvent) {
    event.preventDefault();
    const gaps = skillIds.flatMap((skillId) => {
      const { behaviourIds, firstStep } = plans[skillId]!;
      const { name } = skills.find((s) => s.id === skillId)!;
      if (!firstStep.trim()) return { field: `step-${skillId}`, says: `Write a first step for ${name}. A few words are enough.` };
      if (behaviourIds.length === 0) return { field: `behaviours-${skillId}`, says: `Choose at least one behaviour for ${name}.` };
      return [];
    });
    if (followUp && followUp < date) gaps.push({ field: "follow-up", says: "Choose a day after today, or leave it empty." });
    const [gap] = gaps;
    if (gap) {
      setMissing(gap);
      const at = form.current!.querySelector<HTMLElement>(`#${gap.field}`)!;
      const box = at.querySelector("input");
      if (box) box.closest("details")?.setAttribute("open", "");
      return (box ?? at).focus();
    }
    const focus: Chosen = {
      person,
      assessments: { self: pair.self.id, lead: pair.lead.id },
      date,
      profileId,
      levelId,
      skills: skillIds.map((skillId) => {
        const { behaviourIds, firstStep } = plans[skillId]!;
        const { behaviours } = skills.find((s) => s.id === skillId)!;
        return {
          skillId,
          behaviours: behaviours.flatMap((b) => (behaviourIds.includes(b.id) ? { behaviourId: b.id, behaviour: b.text } : [])),
          firstStep,
        };
      }),
      ...(followUp && { followUp }),
      changedAt: new Date().toISOString(),
    };
    const record = focusRecord(saved?.id ?? crypto.randomUUID(), focus, profile);
    localStorage.removeItem(key);
    startTransition(() => {
      records.keep(record, profile);
      // The Back button then leads to the comparison. A change was started from the saved page.
      go({ page: "start", id: record.id }, saved ? { back: true } : { replace: true });
    });
  }

  return (
    <Page
      name="focus"
      label="Focus skills"
      stage={
        <>
          <div className="who">
            <p className="label">
              {names.self} and {names.lead}
              <span className="wide-only"> · Until the next review</span>
            </p>
          </div>
          <div className="say">
            <p className="say-word" aria-live="polite">
              {skillIds.length ? capital(count(skillIds.length, "skill")).split(" ")[0] : "Choose"}
            </p>
            {skillIds.length > 0 && (
              <p>
                {skillIds.length === 1 ? "skill" : "skills"} to work on until the next review.
                {skillIds.length === most && " Three is the most."}
              </p>
            )}
          </div>
          <div>
            <h1 className="title" tabIndex={-1}>
              What to work on next
            </h1>
            <p className="summary">Choose one to three skills together. Any skill can be a focus, also one where you agree.</p>
          </div>
          <ul className="cards">
            {skills.map(({ id: skillId, name, marks }) => {
              const isChosen = skillIds.includes(skillId);
              return (
                <li key={skillId} className="focus-choice">
                  <label>
                    <input
                      type="checkbox"
                      checked={isChosen}
                      disabled={!isChosen && skillIds.length >= most}
                      onChange={() =>
                        change({
                          skillIds: isChosen ? skillIds.filter((s) => s !== skillId) : [...skillIds, skillId],
                          plans: { ...plans, [skillId]: plans[skillId] ?? newPlan(skillId) },
                        })
                      }
                    />
                    <Travels name={skillId}>
                      <b>{name}</b>
                    </Travels>
                    <span>
                      {sides.map((side) => {
                        const mark = profile.scale.marks.find((m) => m.id === marks.chosen[side]);
                        return (
                          <span key={side}>
                            <PersonBadge name={names[side]} by={side} />
                            {mark && hasLook(mark.id) && <MarkIcon id={mark.id} size={20} />}
                            <span className="sr-only">
                              {names[side]}: {mark?.name ?? "not marked"}.
                            </span>
                          </span>
                        );
                      })}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      }
      side={
        <form id="focus" ref={form} noValidate onSubmit={save}>
          {skillIds.length === 0 && <p className="read hint">Choose a skill, and its first step appears here.</p>}
          {skillIds.map((skillId) => {
            const skill = skills.find((s) => s.id === skillId)!;
            const { behaviourIds, firstStep } = plans[skillId]!;
            const suggested = newPlan(skillId).behaviourIds;
            const all = behavioursAt(profile, skill, levelId);
            const behaviours = skill.behaviours.filter((b) => all.includes(b) || behaviourIds.includes(b.id));
            const isFirst = (b: { id: string }) => suggested.includes(b.id) || saved?.focus.skills.some((s) => s.skillId === skillId && s.behaviours.some((x) => x.behaviourId === b.id));
            const [first, rest] = [behaviours.filter(isFirst), behaviours.filter((b) => !isFirst(b))];
            const box = (b: { id: string; text: string }) => (
              <li key={b.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={behaviourIds.includes(b.id)}
                    onChange={(e) =>
                      setPlan(skillId, {
                        behaviourIds: e.target.checked ? [...behaviourIds, b.id] : behaviourIds.filter((id) => id !== b.id),
                      })
                    }
                  />
                  <span>{b.text}</span>
                </label>
              </li>
            );
            const problem = (field: string) =>
              missing?.field === `${field}-${skillId}` && <Missing>{missing.says}</Missing>;
            return (
              <section key={skillId} className="plan" aria-label={skill.name}>
                <h2>{skill.name}</h2>
                <div>
                  <label className="label" htmlFor={`step-${skillId}`}>
                    First step
                  </label>
                  <textarea
                    id={`step-${skillId}`}
                    className="field"
                    rows={2}
                    placeholder="Something to try in the next two weeks"
                    aria-invalid={missing?.field === `step-${skillId}` || undefined}
                    value={firstStep}
                    onChange={(e) => setPlan(skillId, { firstStep: e.target.value })}
                  />
                  {problem("step")}
                </div>
                <div id={`behaviours-${skillId}`}>
                  <h3 className="label">Behaviours to work on</h3>
                  {first.length > 0 && <ul className="ticks">{first.map(box)}</ul>}
                  {rest.length > 0 && (
                    <details>
                      <summary className="link">
                        {first.length > 0 ? capital(count(rest.length, "more behaviour")) : `Choose from ${count(rest.length, "behaviour")}`}
                      </summary>
                      <ul className="ticks">{rest.map(box)}</ul>
                    </details>
                  )}
                  {problem("behaviours")}
                </div>
              </section>
            );
          })}
          {skillIds.length > 0 && areDifferent && (
            <section className="follow-up">
              <label className="label" htmlFor="follow-up">
                Not enough time today?
              </label>
              <p className="hint" id="follow-up-hint">
                If there are skills with different marks that you have not talked about, set a day for them. Otherwise leave it empty.
              </p>
              <input
                id="follow-up"
                className="field"
                type="date"
                min={date}
                aria-describedby="follow-up-hint"
                value={followUp}
                onChange={(e) => change({ followUp: e.target.value })}
              />
              {missing?.field === "follow-up" && <Missing>{missing.says}</Missing>}
            </section>
          )}
        </form>
      }
      footer={
        <>
          <button type="button" className="button" onClick={() => startTransition(() => go({ page: "compare", id }, { back: true }))}>
            Back
          </button>
          <MainButton type="submit" form="focus" disabled={skillIds.length === 0}>
            Save
          </MainButton>
        </>
      }
    />
  );
}

function Missing({ children }: { children: string }) {
  return (
    <p className="missing" role="alert">
      {children}
    </p>
  );
}

function draftFrom(saved: FocusRecord | undefined): Draft {
  const focus = saved?.focus;
  return {
    since: focus?.changedAt,
    skillIds: focus?.skills.map((s) => s.skillId) ?? [],
    plans: Object.fromEntries(
      focus?.skills.map((s) => [s.skillId, { behaviourIds: s.behaviours.map((b) => b.behaviourId), firstStep: s.firstStep }]) ?? [],
    ),
    followUp: focus?.followUp ?? "",
  };
}

/** What the two had chosen when the page was closed, or when they went back to the comparison for another look. */
function readDraft(key: string, saved: FocusRecord | undefined): Draft | undefined {
  try {
    const { skillIds, plans, followUp, since }: Draft = JSON.parse(localStorage.getItem(key)!);
    if (since !== saved?.focus.changedAt) return undefined;
    // Building it anew fails if anything in it is not as it should be.
    return {
      skillIds: skillIds.map(String),
      plans: Object.fromEntries(
        Object.entries(plans).map(([id, plan]) => [id, { behaviourIds: plan.behaviourIds.map(String), firstStep: plan.firstStep.trimStart() }]),
      ),
      followUp: followUp.trim(),
      since,
    };
  } catch {
    return undefined;
  }
}
