import { useId, useRef, type PointerEvent } from "react";
import type { Scale } from "../../core/index.ts";
import { Bullseye, InfoIcon } from "./icons.tsx";

interface Props {
  mark: Scale["marks"][number];
  /** Set when this mark is the target and the target is visible. */
  targetLevel: string | undefined;
}

/**
 * The "i" on a card. Its popover says what the mark means. On the target mark it also explains the target, and two
 * rings around the marker on the line open it too.
 */
export function Explanation({ mark, targetLevel }: Props) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const rings = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLDivElement>(null);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="mark-info"
        popoverTarget={id}
        popoverTargetAction="show"
        aria-label={`What ${mark.name} means`}
        onPointerEnter={(e) => showOnHover(e, tip.current)}
        onPointerLeave={(e) => hideOnLeave(e, tip.current, button.current)}
      >
        <InfoIcon />
      </button>
      {targetLevel && (
        // For a mouse or a finger. The "i" does the same by keyboard, and the card names the target to screen readers.
        <span
          ref={rings}
          className="target"
          aria-hidden="true"
          onClick={(e) => tip.current?.showPopover({ source: e.currentTarget })}
          onPointerEnter={(e) => showOnHover(e, tip.current)}
          onPointerLeave={(e) => hideOnLeave(e, tip.current, rings.current)}
        />
      )}
      <div
        ref={tip}
        id={id}
        popover="auto"
        className="tip"
        onPointerLeave={(e) => hideOnLeave(e, tip.current, button.current, rings.current)}
      >
        <strong>{mark.name}</strong>
        <p>{mark.meaning}</p>
        {targetLevel && (
          <>
            <hr />
            <strong className="tip-target">
              <Bullseye size={16} />
              {targetLevel} target
            </strong>
            <p>It is the same for everyone at this level and never limits a mark.</p>
          </>
        )}
      </div>
    </>
  );
}

// The browser handles taps, Enter, Escape and clicks elsewhere. Only hover needs code.
function showOnHover(event: PointerEvent<HTMLElement>, tip: HTMLElement | null) {
  if (event.pointerType === "mouse") tip?.showPopover({ source: event.currentTarget });
}

/** Keeps the popover open while the pointer moves onto it, or back to what opened it. */
function hideOnLeave(event: PointerEvent, tip: HTMLElement | null, ...openers: (HTMLElement | null)[]) {
  if (event.pointerType !== "mouse") return;
  const to = event.relatedTarget;
  if (to instanceof Node && [tip, ...openers].some((e) => e?.contains(to))) return;
  tip?.hidePopover();
}
