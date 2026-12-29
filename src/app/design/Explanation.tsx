import { useId, useRef, type PointerEvent, type ReactNode } from "react";

interface Props {
  /** Class of the button, which decides where it sits. */
  className: string;
  /** Name of the button for screen readers. */
  label: string;
  /** What the button shows. */
  symbol: ReactNode;
  /** Class of the box around the button and what is beside it. */
  area?: string;
  /** Stands before the button and opens the explanation on hover too. */
  beside?: ReactNode;
  /** The explanation: a plain line on the stage, on the other side of the curve from the mark's name. */
  children: ReactNode;
}

/** A small button that writes an explanation onto the stage on hover, on a tap and by keyboard. */
export function Explanation({ className, label, symbol, area, beside, children }: Props) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  /** Opened by a click or a key. Then it stays when the pointer leaves. */
  const pinned = useRef(false);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);

  function enter(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    clearTimeout(closing.current);
    tip.current?.showPopover({ source: button.current! });
  }
  /** Leaves time to move across the curve and onto the explanation. */
  function leave(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    closing.current = setTimeout(() => !pinned.current && tip.current?.hidePopover(), 250);
  }

  // The browser handles taps, Enter, Escape and clicks elsewhere. Only hover needs code.
  return (
    <div className={area} onPointerEnter={enter} onPointerLeave={leave}>
      {beside}
      <button
        ref={button}
        type="button"
        className={className}
        popoverTarget={id}
        popoverTargetAction="show"
        aria-label={label}
        onClick={() => (pinned.current = true)}
      >
        {symbol}
      </button>
      <div
        ref={tip}
        id={id}
        popover="auto"
        className={`tip ${className}-tip`}
        onToggle={(e) => e.newState === "closed" && (pinned.current = false)}
      >
        {children}
      </div>
    </div>
  );
}
