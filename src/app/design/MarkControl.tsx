import {
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import type { Scale } from "../../core/index.ts";
import { places, strokes } from "./curve.ts";
import { MarkIcon, PlantedTarget } from "./icons.tsx";
import { hasLook, shown } from "./looks.ts";
import { curve, nearest, Swell, type Curve } from "./swell.ts";

const lines = {
  narrow: strokes(places.narrow[1], places.narrow[2], { width: 272, height: 224 }),
  wide: strokes(places.wide[1], places.wide[2], { width: 560, height: 240 }),
};

interface Props {
  /** Lowest first. */
  marks: Scale["marks"];
  value: string | undefined;
  onChange: (markId: string) => void;
  /** Read out as the name of the group, for example "Your mark for Testing". */
  label: string;
  /** Appears only once a mark is chosen, so that it does not steer the choice. */
  target?: { markId: string; levelName: string };
  /** Takes the focus at once, for example after the button that cleared the mark is gone. */
  autoFocus?: boolean;
}

/**
 * Chooses one mark on the curve. Place it inside a `Stage` with the same mark, which gives it its colours.
 *
 * The marks are radio buttons. A mouse can also click anywhere near the line, and a finger can run along it and let go
 * at a mark. The line shows by its swell what will be chosen, see swell.ts.
 */
export function MarkControl({ marks, value, onChange, label, target, autoFocus }: Props) {
  const id = useId();
  /** Whether someone has chosen a mark here. A mark that was there from the start does not make an entrance. */
  const [moved, setMoved] = useState(false);
  /** The mark within reach of the pointer or the keyboard. Its meaning appears. */
  const [near, setNear] = useState<number>();
  /** Whether the pointer is on the target's flag */
  const [atFlag, setAtFlag] = useState(false);
  const chosen = marks.findIndex((m) => m.id === value);
  const targetAt = chosen < 0 ? -1 : marks.findIndex((m) => m.id === target?.markId);

  const root = useRef<HTMLDivElement>(null);
  const swellPath = useRef<SVGPathElement>(null);
  const swell = useRef<Swell>(null);
  /** A finger on the line: where it started, and whether it has moved since */
  const drag = useRef<{ x: number; y: number; moved: boolean }>(null);

  const box = () => swellPath.current!.ownerSVGElement!.getBoundingClientRect();
  const place = (event: PointerEvent | MouseEvent | globalThis.PointerEvent) => {
    const { x, y } = box();
    return nearest(currentCurve(root.current!, swellPath.current!), event.clientX - x, event.clientY - y);
  };
  const choose = (index: number) => {
    const input = root.current!.querySelectorAll("input")[index]!;
    input.focus({ preventScroll: true });
    input.click();
  };

  useEffect(() => {
    if (autoFocus) root.current!.querySelector("input")!.focus({ preventScroll: true });
  }, []);

  // Before the page can be used: a quick Tab key gets here sooner than an ordinary effect.
  useLayoutEffect(() => {
    const line = new Swell(swellPath.current!, () => currentCurve(root.current!, swellPath.current!));
    swell.current = line;
    const resized = new ResizeObserver(() => swellPath.current && line.draw());
    resized.observe(root.current!);
    return () => {
      line.stop();
      resized.disconnect();
    };
  }, []);

  useEffect(() => {
    swell.current!.chosen = chosen < 0 ? undefined : chosen;
    if (chosen < 0) swell.current!.wave(marks.length);
  }, [chosen, marks.length]);

  // The line notices a mouse on the whole stage, not only on the control.
  useEffect(() => {
    const stage = root.current!.closest<HTMLElement>(".stage") ?? root.current!;
    const leave = () => {
      setNear(undefined);
      setAtFlag(false);
      swell.current!.rest();
    };
    const move = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const at = event.target as Element;
      const { at: along, mark, closeness } = place(event);
      // On a name it is that mark, however far the line is.
      const name = at.closest<HTMLElement>(".mark-label")?.closest<HTMLElement>("[data-index]")?.dataset.index;
      const caught = name === undefined ? mark : Number(name);
      setNear(caught);
      setAtFlag(at.closest(".target") !== null);
      swell.current!.go(caught ?? along, caught === undefined ? closeness : 1);
    };
    /** After a tap, an explanation stays until the next touch somewhere else. */
    const elsewhere = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== "mouse" && !root.current!.contains(event.target as Node)) leave();
    };
    const leaveWithMouse = (event: globalThis.PointerEvent) => event.pointerType === "mouse" && leave();
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerleave", leaveWithMouse);
    document.addEventListener("pointerdown", elsewhere);
    return () => {
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerleave", leaveWithMouse);
      document.removeEventListener("pointerdown", elsewhere);
    };
  }, []);

  function touchStart(event: PointerEvent) {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    const at = event.target as Element;
    setAtFlag(at.closest(".target") !== null);
    if (at.closest(".curve-reach, .mark-point")) drag.current = { x: event.clientX, y: event.clientY, moved: false };
  }
  function touchMove(event: PointerEvent) {
    const start = drag.current;
    if (!start || !event.isPrimary) return;
    start.moved ||= Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5;
    if (!start.moved) return;
    const { at, mark, closeness } = place(event);
    setNear(mark);
    swell.current!.go(mark ?? at, mark === undefined ? Math.max(closeness, 0.5) : 1);
  }
  function touchEnd(event: PointerEvent) {
    const start = drag.current;
    if (!start || !event.isPrimary) return;
    drag.current = null;
    if (!start.moved) return;
    swell.current!.rest();
    const { mark } = place(event);
    if (event.type === "pointerup" && mark !== undefined) choose(mark);
    else setNear(undefined);
  }

  /** A click beside the names and markers chooses the mark in reach. Halfway between two marks it chooses nothing. */
  function click(event: MouseEvent) {
    if ((event.target as Element).closest("label, input, .target")) return;
    const { mark, distance } = place(event);
    const touch = (event.nativeEvent as globalThis.PointerEvent).pointerType === "touch";
    if (mark !== undefined && (!touch || distance < 40)) choose(mark);
  }

  function key(event: KeyboardEvent) {
    if (event.key === "Escape") return setNear(undefined);
    // Radio buttons treat "up" as "previous". On a rising curve, up has to lead to the higher mark.
    const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!step || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    choose((Number(event.target.dataset.index) + step + marks.length) % marks.length);
  }

  return (
    <div className="mark-control" ref={root}>
      <div
        className="curve"
        data-moved={moved || undefined}
        data-near={near !== undefined || undefined}
        onPointerDown={touchStart}
        onPointerMove={touchMove}
        onPointerUp={touchEnd}
        onPointerCancel={touchEnd}
        onClick={click}
      >
        {(["narrow", "wide"] as const).map((layout) => (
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
            <path className="curve-reach" d={wholeLine} />
          </svg>
        ))}
        <svg className="curve-line" aria-hidden="true">
          <path className="swell" ref={swellPath} />
        </svg>

        {chosen < 0 && (
          <div className="mark-word">
            <p className="mark-word-name" aria-hidden="true">
              Choose
            </p>
            <p className="mark-word-hint" id={`${id}-hint`}>
              Pick what fits the last few times best.
            </p>
          </div>
        )}

        <div role="radiogroup" aria-label={label} aria-describedby={chosen < 0 ? `${id}-hint` : undefined} onKeyDown={key}>
          {marks.map((mark, index) => {
            if (!hasLook(mark.id)) throw new Error(`The design has no look for the mark ${mark.id}`);
            const isTarget = target !== undefined && index === targetAt;
            const input = `${id}-${mark.id}`;
            return (
              <div
                key={mark.id}
                className="mark-choice on-curve"
                data-at={mark.id}
                data-index={index}
                data-near={index === near || undefined}
                data-target={isTarget || undefined}
              >
                {isTarget && (
                  <span className="target" aria-hidden="true">
                    <PlantedTarget />
                  </span>
                )}
                <label className="mark-point" htmlFor={input}>
                  <MarkIcon id={mark.id} size={27} />
                </label>
                <label className="mark-label">
                  <input
                    id={input}
                    type="radio"
                    name={id}
                    value={mark.id}
                    data-index={index}
                    checked={index === chosen}
                    onFocus={(e) => {
                      setNear(index);
                      if (index !== chosen && e.currentTarget.matches(":focus-visible")) swell.current!.go(index, 1);
                    }}
                    onBlur={() => {
                      setNear(undefined);
                      swell.current!.rest();
                    }}
                    onChange={() => {
                      setMoved(true);
                      setNear(index); // Safari does not focus a radio button on a tap.
                      onChange(mark.id);
                    }}
                  />
                  <span className="mark-name">{mark.name}</span>
                  {/* The line, the explanation and the target's flag say this to everyone who sees them. */}
                  <span className="sr-only">
                    {shown[mark.id] ? ", shown. " : ", not shown. "}
                    {mark.meaning}. {isTarget && `${target.levelName} target.`}
                  </span>
                </label>
                <p className="tip" aria-hidden="true">
                  {mark.meaning}
                </p>
                {isTarget && (
                  <p className="target-name" data-open={atFlag || undefined} aria-hidden="true">
                    {target.levelName} target
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {value !== undefined && hasLook(value) && (
          <span className="mark-chosen on-curve" data-at={value}>
            <MarkIcon id={value} size={25} />
          </span>
        )}
      </div>
    </div>
  );
}

const wholeLine = strokes(0, 0, { width: 100, height: 100 }).at(-1)!.d;

const curves = new Map<string, Curve>();

/** The line as it is on the screen now. Only the pointer needs it in pixels, so it is measured when a pointer comes. */
function currentCurve(control: HTMLElement, path: SVGPathElement): Curve {
  const { width, height } = path.ownerSVGElement!.getBoundingClientRect();
  const layout = control.querySelector(".curve-line-wide")!.getBoundingClientRect().width > 0 ? "wide" : "narrow";
  const key = `${layout} ${width} ${height}`;
  let found = curves.get(key);
  if (!found) {
    curves.clear();
    curves.set(key, (found = curve(places[layout], width, height)));
  }
  return found;
}
