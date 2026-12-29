import type { ReactNode } from "react";
import type { MarkId } from "./looks.ts";

// Two rings mean the target. No other icon may look like a bullseye.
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

function Icon({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg
      className="mark-icon"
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
  return <Icon size={size}>{markShapes[id]}</Icon>;
}

export function Bullseye({ size = 24 }: { size?: number }) {
  return (
    <Icon size={size}>
      <circle cx="12" cy="12" r="10" strokeWidth="2" />
      <circle cx="12" cy="12" r="5.9" strokeWidth="2" />
      <circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function InfoIcon() {
  return (
    <Icon size={20}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.4" strokeWidth="2" />
      <circle cx="12" cy="7.7" r="1.25" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function FlagIcon({ kind }: { kind: "strength" | "focus" }) {
  return (
    <Icon size={16}>
      {kind === "strength" ? (
        <path d="M12 3L14.6 9.4L21 12L14.6 14.6L12 21L9.4 14.6L3 12L9.4 9.4Z" strokeWidth="2.2" strokeLinejoin="round" />
      ) : (
        <path d="M17 10.5a6.5 6.5 0 1 1-13 0a6.5 6.5 0 1 1 13 0M15.4 15.4L20.5 20.5" strokeWidth="2.3" />
      )}
    </Icon>
  );
}
