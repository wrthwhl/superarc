import { useId, type CSSProperties, type KeyboardEvent } from "react";
import type { Scale } from "../../core/index.ts";
import { strokes, type Stroke } from "./curve.ts";
import { Explanation } from "./Explanation.tsx";
import { MarkIcon } from "./icons.tsx";
import { hasLook, shown } from "./looks.ts";

// Where the second and third mark sit, as in mark-control.css.
const narrow = <Line className="curve-line-narrow" strokes={strokes(0.28, 0.72, { width: 272, height: 262 })} />;
const wide = <Line className="curve-line-wide" strokes={strokes(1 / 3, 2 / 3, { width: 520, height: 280 })} />;

interface Props {
  /** Lowest first. */
  marks: Scale["marks"];
  value: string | undefined;
  onChange: (markId: string) => void;
  /** Read out as the name of the group, for example "Your mark for Testing". */
  label: string;
  /** Appears only once a mark is chosen, so that it does not steer the choice. */
  target?: { markId: string; levelName: string };
}

/** Chooses one mark on the curve. Place it inside a `Stage` with the same mark, which gives it its colours. */
export function MarkControl({ marks, value, onChange, label, target }: Props) {
  const id = useId();
  const chosen = marks.find((m) => m.id === value);
  const targetMark = chosen && marks.find((m) => m.id === target?.markId);

  // Radio buttons treat "up" as "previous". On a rising curve, up has to lead to the higher mark.
  function moveUpOrDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!step || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    const inputs = [...event.currentTarget.querySelectorAll("input")];
    const next = inputs.at((inputs.indexOf(event.target) + step) % inputs.length)!;
    next.focus();
    next.click();
  }

  return (
    <div className="mark-control">
      <div className="curve">
        {narrow}
        {wide}

        <div className="mark-word">
          {chosen ? (
            // The chosen radio button already says this to a screen reader.
            <p key={chosen.id} className="mark-word-name" data-mark={chosen.id} aria-hidden="true">
              {chosen.name}
            </p>
          ) : (
            <>
              <p className="mark-word-name" aria-hidden="true">
                Choose
              </p>
              <p className="mark-word-hint" id={`${id}-hint`}>
                Pick what fits the last few times best.
              </p>
            </>
          )}
        </div>

        <div
          role="radiogroup"
          aria-label={label}
          aria-describedby={chosen ? undefined : `${id}-hint`}
          onKeyDown={moveUpOrDown}
        >
          {marks.map((mark) => {
            if (!hasLook(mark.id)) throw new Error(`The design has no look for the mark ${mark.id}`);
            const targetLevel = mark.id === targetMark?.id ? target?.levelName : undefined;
            const input = `${id}-${mark.id}`;
            return (
              <div key={mark.id} className="mark-choice on-curve" data-at={mark.id}>
                <div className="mark-card">
                  <label>
                    <input
                      id={input}
                      type="radio"
                      name={id}
                      value={mark.id}
                      checked={mark.id === value}
                      onChange={() => onChange(mark.id)}
                    />
                    <span className="mark-name">{mark.name}</span>
                    {/* The line, the "i" and the rings say this to everyone who sees them. */}
                    <span className="sr-only">
                      {shown[mark.id] ? ", shown. " : ", not shown. "}
                      {mark.meaning}. {targetLevel && `${targetLevel} target.`}
                    </span>
                  </label>
                </div>
                <Explanation mark={mark} targetLevel={targetLevel} />
                <label className="mark-point" htmlFor={input}>
                  <MarkIcon id={mark.id} size={27} />
                </label>
              </div>
            );
          })}
        </div>

        {chosen && hasLook(chosen.id) && (
          <span className="mark-chosen on-curve" data-at={chosen.id}>
            <MarkIcon id={chosen.id} size={25} />
          </span>
        )}
      </div>
    </div>
  );
}

function Line({ className, strokes }: { className: string; strokes: Stroke[] }) {
  return (
    <svg className={`curve-line ${className}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {strokes.map(({ d, shown }, i) => (
        <path key={i} d={d} style={{ "--shown": shown.toFixed(3) } as CSSProperties} />
      ))}
    </svg>
  );
}
