import type { ReactNode } from "react";
import { FlagIcon } from "./icons.tsx";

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

/** Flags one behaviour as a strength or a focus. */
export function FlagButton(props: {
  kind: "strength" | "focus";
  behaviour: string;
  pressed: boolean;
  onToggle: () => void;
}) {
  const { kind, behaviour, pressed, onToggle } = props;
  const name = kind === "strength" ? "Strength" : "Focus";
  return (
    <button
      type="button"
      className="button flag"
      data-kind={kind}
      aria-pressed={pressed}
      aria-label={`${name}: ${behaviour}`}
      onClick={onToggle}
    >
      <FlagIcon kind={kind} />
      {name}
    </button>
  );
}
