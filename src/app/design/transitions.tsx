// How things move when one page follows another. Change pages inside React's startTransition, and the browser moves
// everything on one clock: the sheets stay and change size, what is on both pages travels, only the words change.
// The timing is in base.css. With reduced motion, or without support for view transitions, the page simply changes.
import { ViewTransition, type ReactNode } from "react";

/** A sheet that both pages have, such as the stage. Put its content into `Words`. */
export function Paper({ name, children }: { name: string; children: ReactNode }) {
  return (
    <ViewTransition name={`paper-${name}`} default="paper">
      {children}
    </ViewTransition>
  );
}

/**
 * What is written on a sheet. The old words go before the new ones come. Between two skills the layout is the same, so
 * the words dissolve instead and the curve seems to stand still: call `addTransitionType("same-layout")` for that.
 */
export function Words({ name, children }: { name: string; children: ReactNode }) {
  return (
    <ViewTransition name={`words-${name}`} default={{ "same-layout": "same", default: "words" }}>
      {children}
    </ViewTransition>
  );
}

/**
 * Something that is on both pages and moves from its old place to its new one: a person's name, a skill, the role,
 * the level, the main button. Use the same name on both pages, and only once on each.
 */
export function Travels({ name, children }: { name: string; children: ReactNode }) {
  return (
    <ViewTransition name={`travels-${name}`} default={{ "same-layout": "same", default: "travels" }}>
      {children}
    </ViewTransition>
  );
}
