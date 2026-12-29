import type { CSSProperties } from "react";
import { piece, places, strokes } from "./curve.ts";

export const layouts = ["narrow", "wide"] as const;

const lines = {
  narrow: strokes(places.narrow[1], places.narrow[2], { width: 272, height: 224 }),
  wide: strokes(places.wide[1], places.wide[2], { width: 560, height: 240 }),
};

/** The line from "not shown" to "shown", once for each layout. CSS shows the one that fits. */
export function CurveLine({ answersToTouch }: { answersToTouch?: boolean }) {
  return layouts.map((layout) => (
    <svg
      key={layout}
      className={`curve-line curve-line-${layout}`}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {lines[layout].map(({ d, shown }, i) => (
        <path key={i} d={d} style={{ "--shown": shown.toFixed(3) } as CSSProperties} />
      ))}
      {/* Wide and invisible, for fingers */}
      {answersToTouch && <path className="curve-reach" d={piece(0, 1)} />}
    </svg>
  ));
}
