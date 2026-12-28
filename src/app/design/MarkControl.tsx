import { useId, type CSSProperties, type KeyboardEvent } from "react";
import type { Scale } from "../../core/index.ts";
import { strokes, type Stroke } from "./curve.ts";
import { MarkIcon } from "./icons.tsx";
import { hasLook, shown } from "./looks.ts";
import { Target } from "./Target.tsx";

// Where the second and third mark sit, as in mark-control.css.
const narrow = <Line className="curve-line-narrow" strokes={strokes(1 / 4, 3 / 4, { width: 296, height: 296 })} />;
const wide = <Line className="curve-line-wide" strokes={strokes(1 / 3, 2 / 3, { width: 520, height: 260 })} />;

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
            return (
              <label key={mark.id} className="mark-choice on-curve" data-at={mark.id}>
                <span className="mark-point" data-shown={shown[mark.id]} />
                <span className="mark-card">
                  <input
                    type="radio"
                    name={id}
                    value={mark.id}
                    checked={mark.id === value}
                    onChange={() => onChange(mark.id)}
                  />
                  <MarkIcon id={mark.id} />
                  <span className="mark-name">{mark.name}</span>
                  {/* The line says this to everyone who sees it. */}
                  <span className="sr-only">{shown[mark.id] ? ", shown. " : ", not shown. "}</span>
                  <span className="mark-meaning">{mark.meaning}</span>
                </span>
              </label>
            );
          })}
        </div>

        {chosen && <span className="mark-chosen on-curve" data-at={chosen.id} />}
        {target && targetMark && hasLook(targetMark.id) && (
          <Target at={targetMark.id} markName={targetMark.name} levelName={target.levelName} />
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
