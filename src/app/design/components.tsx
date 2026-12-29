import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { Scale } from "../../core/index.ts";
import { DiffersIcon, MarkIcon } from "./icons.tsx";
import { hasLook, type MarkId } from "./looks.ts";
import { Travels } from "./transitions.tsx";

/** The coloured ground of a skill. It takes the colours of the chosen mark, or neutral ones without a mark. */
export function Stage({ mark, label, children }: { mark: string | undefined; label: string; children: ReactNode }) {
  return (
    <section className="stage" data-mark={mark} aria-label={label}>
      {children}
    </section>
  );
}

/** One person's sign: a circle for the person themselves, a diamond for their lead. */
export function PersonBadge({ name, by }: { name: string; by: "self" | "lead" }) {
  return (
    <span className="person" data-by={by} aria-hidden="true">
      {[...name][0]?.toUpperCase()}
    </span>
  );
}

/** A mark in its own colour, for a neutral ground such as the cards of the comparison. */
export function MarkBadge({ id, size }: { id: MarkId; size?: number }) {
  return (
    <span className="mark-badge" data-mark={id}>
      <MarkIcon id={id} size={size} />
    </span>
  );
}

/** The skills of a review, as a row of buttons. The chosen one scrolls into view on a phone. */
export function SkillButtons(props: {
  skills: {
    id: string;
    name: string;
    /** The mark, once there is one. In the comparison both, when they differ */
    marks: Scale["marks"];
    /** Without weight, the button steps back: nothing marked yet, or nothing to talk about. */
    weight: boolean;
    /** Read out after the name */
    says: string;
    /** Whether one of its behaviours has a mark of its own */
    differs: boolean;
  }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const { skills, value, onChange } = props;
  const row = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const strip = row.current!;
    const button = strip.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!button || strip.scrollWidth <= strip.clientWidth) return;
    const start = button.offsetLeft - strip.offsetLeft;
    const visible = start >= strip.scrollLeft + 10 && start + button.offsetWidth <= strip.scrollLeft + strip.clientWidth;
    if (!visible) strip.scrollLeft = start - 14;
  }, [value]);

  return (
    <div className="skill-buttons" role="group" aria-label="Skills" ref={row}>
      {skills.map(({ id, name, marks, weight, says, differs }) => (
        <Travels key={id} name={id}>
          <button
            type="button"
            className="skill-button"
            aria-pressed={id === value}
            data-weight={weight || undefined}
            onClick={() => onChange(id)}
          >
            {marks.map(({ id }) => hasLook(id) && <MarkIcon key={id} id={id} size={18} />)}
            <span>{name}</span>
            {differs && <DiffersIcon size={18} />}
            <span className="sr-only">
              {differs && ", a behaviour differs"}, {says}
            </span>
          </button>
        </Travels>
      ))}
    </div>
  );
}
