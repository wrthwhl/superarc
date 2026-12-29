import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Behaviour, Scale } from "../../core/index.ts";
import { MarkBadge } from "./components.tsx";
import { DiffersIcon, FlagIcon, MarkIcon, PinIcon } from "./icons.tsx";
import { hasLook } from "./looks.ts";

export interface Picked {
  flag?: "strength" | "focus" | undefined;
  /** A mark of its own, which differs from the skill's */
  markId?: string | undefined;
  comment?: string | undefined;
}

interface Props {
  behaviours: Behaviour[];
  marks: Scale["marks"];
  /** The mark of the skill. Without one there is nothing to differ from, so "Differs" is not offered. */
  skillMark: string | undefined;
  picked: (behaviourId: string) => Picked | undefined;
  onPick: (behaviour: Behaviour, change: Picked) => void;
}

const flagNames = { strength: "Strength", focus: "Focus" } as const;
const kinds = { flag: { name: "Pin", icon: <PinIcon /> }, mark: { name: "Differs", icon: <DiffersIcon /> } } as const;
type Kind = keyof typeof kinds;

/**
 * The behaviours that a mark is measured against. Each has two quiet buttons: a pin picks it out as a strength or a
 * focus, and "Differs" gives it a mark of its own. Most stay untouched. What was chosen stands below the behaviour,
 * and opens the choices again.
 */
export function BehaviourList({ behaviours, marks, skillMark, picked, onPick }: Props) {
  const heading = useId();
  /** The one choice that is open */
  const [open, setOpen] = useState<{ id: string; kind: Kind }>();
  const list = useRef<HTMLUListElement>(null);
  /** Where the keyboard goes on after the next change, since the button that was pressed may be gone. */
  const focusNext = useRef<string>(undefined);

  useEffect(() => {
    const wanted = focusNext.current;
    if (wanted === undefined) return;
    focusNext.current = undefined;
    const group = list.current!.querySelector<HTMLElement>(`[data-choices="${wanted}"]`);
    const button = group
      ? (group.querySelector<HTMLElement>("[aria-pressed=true]") ?? group.querySelector<HTMLElement>("button"))
      : list.current!.querySelector<HTMLElement>(`[data-opens="${wanted}"]`);
    button?.focus({ preventScroll: true });
  });

  const show = (id: string, kind: Kind, isOpen: boolean) => {
    setOpen(isOpen ? undefined : { id, kind });
    focusNext.current = `${id} ${kind}`;
  };
  const choose = (behaviour: Behaviour, kind: Kind, change: Picked) => {
    onPick(behaviour, change);
    setOpen(undefined);
    focusNext.current = `${behaviour.id} ${kind}`;
  };

  return (
    <section className="behaviour-list" aria-labelledby={heading} data-differs={skillMark !== undefined || undefined}>
      <div className="behaviour-head">
        <h2 className="label" id={heading}>
          Behaviours
        </h2>
        <div className="behaviour-buttons" aria-hidden="true">
          <span>{kinds.flag.name}</span>
          {skillMark !== undefined && <span>{kinds.mark.name}</span>}
        </div>
      </div>
      <ul ref={list}>
        {behaviours.map((behaviour) => {
          const { id, text } = behaviour;
          const { flag, markId, comment = "" } = picked(id) ?? {};
          const own = marks.find((m) => m.id === markId);
          const isOpen = (kind: Kind) => open?.id === id && open.kind === kind;
          const offered: Kind[] = skillMark === undefined ? ["flag"] : ["flag", "mark"];
          const has = { flag: flag !== undefined, mark: own !== undefined };

          const value = (kind: Kind, name: string, icon: ReactNode) => (
            <button
              key={kind}
              type="button"
              className="behaviour-value"
              data-opens={`${id} ${kind}`}
              aria-expanded="false"
              aria-label={`${kind === "mark" ? "Differs, " : ""}${name}, change: ${text}`}
              onClick={() => show(id, kind, false)}
            >
              {icon}
              {name}
            </button>
          );

          return (
            <li key={id} data-flag={flag}>
              <p>{text}</p>
              {((flag && !isOpen("flag")) || (own && !isOpen("mark"))) && (
                <div className="behaviour-values">
                  {flag &&
                    !isOpen("flag") &&
                    value("flag", flagNames[flag], <span className="flag-badge"><FlagIcon kind={flag} size={18} /></span>)}
                  {own && !isOpen("mark") && hasLook(own.id) && value("mark", own.name, <MarkBadge id={own.id} size={20} />)}
                </div>
              )}
              <div className="behaviour-buttons">
                {offered.map(
                  (kind) =>
                    !has[kind] && (
                      <button
                        key={kind}
                        type="button"
                        className="behaviour-button"
                        data-kind={kind}
                        data-opens={`${id} ${kind}`}
                        aria-expanded={isOpen(kind)}
                        aria-label={`${kinds[kind].name}: ${text}`}
                        onClick={() => show(id, kind, isOpen(kind))}
                      >
                        {kinds[kind].icon}
                        <span>{kinds[kind].name}</span>
                      </button>
                    ),
                )}
              </div>
              {open?.id === id && offered.includes(open.kind) && (
                <div
                  className="behaviour-choices"
                  role="group"
                  aria-label={open.kind === "flag" ? "Pin this behaviour as" : "The mark for this behaviour"}
                  data-choices={`${id} ${open.kind}`}
                  onKeyDown={(e) => e.key === "Escape" && show(id, open.kind, true)}
                >
                  {open.kind === "flag"
                    ? (["strength", "focus"] as const).map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          aria-pressed={kind === flag}
                          onClick={() => choose(behaviour, "flag", { flag: kind })}
                        >
                          <FlagIcon kind={kind} size={18} />
                          {flagNames[kind]}
                        </button>
                      ))
                    : marks.map(
                        ({ id: markId, name }) =>
                          markId !== skillMark && (
                            <button
                              key={markId}
                              type="button"
                              aria-pressed={markId === own?.id}
                              onClick={() => choose(behaviour, "mark", { markId })}
                            >
                              {hasLook(markId) && <MarkIcon id={markId} size={20} />}
                              {name}
                            </button>
                          ),
                      )}
                  {has[open.kind] && (
                    <button
                      type="button"
                      className="behaviour-remove"
                      onClick={() => choose(behaviour, open.kind, open.kind === "flag" ? { flag: undefined } : { markId: undefined })}
                    >
                      Remove
                    </button>
                  )}
                </div>
              )}
              {(flag || own) && (
                <input
                  className="field"
                  value={comment}
                  aria-label={`What did you see? ${text}`}
                  placeholder="What did you see? Optional"
                  onChange={(e) => onPick(behaviour, { comment: e.target.value })}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
