import type { ReactNode } from "react";
import type { MarkId } from "./looks.ts";

const markShapes: Record<MarkId, ReactNode> = {
  "mark-1": <circle cx="12" cy="12" r="8.2" strokeDasharray="3.2 3.2" />,
  "mark-2": (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 3.8A8.2 8.2 0 0 1 12 20.2Z" fill="currentColor" stroke="none" />
    </>
  ),
  "mark-3": (
    <>
      <path d="M7.5 4.2H4.2V7.5M16.5 4.2H19.8V7.5M7.5 19.8H4.2V16.5M16.5 19.8H19.8V16.5" />
      <rect x="8" y="8" width="8" height="8" rx="1.5" fill="currentColor" stroke="none" />
    </>
  ),
  "mark-4": (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M6.6 13.4c1.8-3.2 3.7-3.2 5.4-1.4s3.6 1.8 5.4-1.4" strokeWidth="2.1" />
    </>
  ),
};

function Icon({ size, className, children }: { size: number; className?: string; children: ReactNode }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function MarkIcon({ id, size = 22 }: { id: MarkId; size?: number }) {
  return (
    <Icon className="mark-icon" size={size}>
      {markShapes[id]}
    </Icon>
  );
}

const cloth = "M6-40C11-45 15-37 20-40S27-43 30-41C28-36.5 28-32.5 29.5-28C25-30.5 22-28 18-27S9-30.5 4.2-27Z";

/** The target: a flag with a leaning post. Not to be confused with the flags on a behaviour, see `FlagIcon`. */
export function TargetIcon({ size = 18 }: { size?: number }) {
  return (
    <Icon className="target-icon" size={size}>
      <g transform="translate(3 22.5) scale(.49)" strokeLinejoin="round">
        <path d="M0 0L6.3-42" strokeWidth="4" />
        <path d={cloth} strokeWidth="1.5" fill="currentColor" />
      </g>
    </Icon>
  );
}

/** The same flag, large enough for a fold in the cloth. Its foot is at 6, 43. */
export function PlantedTarget() {
  return (
    <svg
      viewBox="-6 -43 44 43"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      overflow="visible"
      aria-hidden="true"
    >
      <path d="M0 0L6.4-43" />
      <path d={cloth} strokeWidth="1.2" fill="currentColor" />
      <path
        d="M13.5-39.6C16-38.6 18-39 20-40C19-36 19-31 18-27C16.4-26.6 14.4-27 12.6-27.6C13.6-31.5 14.2-35 13.5-39.6Z"
        className="target-fold"
        stroke="none"
      />
    </svg>
  );
}

export function FlagIcon({ kind, size = 16 }: { kind: "strength" | "focus"; size?: number }) {
  return (
    <Icon size={size}>
      {kind === "strength" ? (
        <path d="M12 3L14.6 9.4L21 12L14.6 14.6L12 21L9.4 14.6L3 12L9.4 9.4Z" strokeWidth="2.2" strokeLinejoin="round" />
      ) : (
        <path d="M17 10.5a6.5 6.5 0 1 1-13 0a6.5 6.5 0 1 1 13 0M15.4 15.4L20.5 20.5" strokeWidth="2.3" />
      )}
    </Icon>
  );
}

/** Picks a behaviour out as a strength or a focus. Not a flag, because a flag on this screen is the target. */
export function PinIcon({ size = 22 }: { size?: number }) {
  return (
    <Icon size={size}>
      <path d="M9 4H15L14.4 10L17.5 13.5H6.5L9.6 10ZM12 13.5V20.5" strokeWidth="1.7" strokeLinejoin="round" />
    </Icon>
  );
}

/** A behaviour that leaves the line of its skill. The same sign on the button that sets it and on the skill. */
export function DiffersIcon({ size = 22 }: { size?: number }) {
  return (
    <Icon size={size}>
      <path d="M4 16.5H20M7 16.5C13.5 16.5 11.5 7.5 19 7.5" strokeWidth="1.7" />
    </Icon>
  );
}

export function LockIcon({ size = 24 }: { size?: number }) {
  return (
    <Icon size={size}>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.4" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </Icon>
  );
}

export function MoonIcon({ size = 18 }: { size?: number }) {
  return (
    <Icon size={size}>
      <path d="M20.2 14.8A8.5 8.5 0 0 1 9.2 3.8a8.5 8.5 0 1 0 11 11Z" strokeWidth="2" strokeLinejoin="round" />
    </Icon>
  );
}

/** Superarc's own sign: the curve with the two people on it */
export function SuperarcIcon({ size = 20 }: { size?: number }) {
  return (
    <Icon size={size}>
      <path d="M4 17C7 8 15 6 20 7" strokeWidth="2.4" />
      <circle cx="9.5" cy="11.2" r="2.3" fill="currentColor" stroke="none" />
      <rect x="15.2" y="5.2" width="4.2" height="4.2" transform="rotate(45 17.3 7.3)" fill="currentColor" stroke="none" />
    </Icon>
  );
}
