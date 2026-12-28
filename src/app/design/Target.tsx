import { useId, useRef } from "react";
import { Bullseye } from "./icons.tsx";
import type { MarkId } from "./looks.ts";

/** A bullseye without text at its mark on the curve. A popover explains it on hover, on a tap and by keyboard. */
export function Target({ at, markName, levelName }: { at: MarkId; markName: string; levelName: string }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);

  // The browser handles taps, Enter, Escape and clicks elsewhere. Only hover needs code.
  const leave = (to: EventTarget | null) => {
    if (to instanceof Node && (button.current?.contains(to) || tip.current?.contains(to))) return;
    tip.current?.hidePopover();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className="target on-curve"
        data-at={at}
        popoverTarget={id}
        popoverTargetAction="show"
        aria-label={`${levelName} target: ${markName}`}
        aria-describedby={`${id}-text`}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") tip.current?.showPopover({ source: e.currentTarget });
        }}
        onPointerLeave={(e) => e.pointerType === "mouse" && leave(e.relatedTarget)}
      >
        <Bullseye />
      </button>
      <div
        ref={tip}
        id={id}
        popover="auto"
        className="tip"
        onPointerLeave={(e) => e.pointerType === "mouse" && leave(e.relatedTarget)}
      >
        <strong>
          {levelName} target: {markName}
        </strong>
        <span id={`${id}-text`}>It is the same for everyone at this level and never limits a mark.</span>
      </div>
    </>
  );
}
