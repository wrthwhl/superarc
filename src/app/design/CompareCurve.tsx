import { useId, useState, type CSSProperties } from "react";
import type { Scale } from "../../core/index.ts";
import { PersonBadge } from "./components.tsx";
import { piece, places } from "./curve.ts";
import { CurveLine, layouts } from "./CurveLine.tsx";
import { MarkIcon, PlantedTarget } from "./icons.tsx";
import { hasLook, shown } from "./looks.ts";

const sides = ["self", "lead"] as const;
/** Mark ids. A side that did not mark the skill has none. */
export type BothMarks = Partial<Record<(typeof sides)[number], string | undefined>>;

/**
 * Two people on one curve, and the way between them. Place it inside a `Stage` that has their mark when both chose the
 * same one, and no mark otherwise. Keep it in place when the skill changes: then the two walk along the line.
 */
export function CompareCurve(props: {
  /** Lowest first. */
  marks: Scale["marks"];
  chosen: BothMarks;
  names: { self: string; lead: string };
  target: { markId: string; levelName: string } | undefined;
  /** Last time's marks, as small tags where they differ from now */
  before: { chosen: BothMarks; label: string } | undefined;
  /** Whether both views have just opened. Then the two walk to their marks from last time's, or from the start of the line. */
  opening: boolean;
}) {
  const { marks, chosen, names, target, before, opening } = props;
  const id = useId();
  /** The mark whose explanation is open */
  const [near, setNear] = useState<number>();
  const [atFlag, setAtFlag] = useState(false);
  const { self, lead } = chosen;
  const isSame = self !== undefined && self === lead;
  const indexOf = (markId: string | undefined) => marks.findIndex((m) => m.id === markId);
  const [from, to] = [indexOf(self), indexOf(lead)];
  const [low, high] = from < to ? (["self", "lead"] as const) : (["lead", "self"] as const);

  return (
    <div className="mark-control compare-curve">
      <div
        className="curve"
        data-near={near !== undefined || undefined}
        data-opening={opening || undefined}
        onPointerDown={() => setNear(undefined)}
      >
        <CurveLine />
        {!isSame &&
          from >= 0 &&
          to >= 0 &&
          layouts.map((layout) => {
            const [a, b] = [places[layout][Math.min(from, to)]!, places[layout][Math.max(from, to)]!];
            const gradient = `${id}${layout}`;
            return (
              <svg
                key={`${layout} ${from} ${to}`}
                className={`curve-line curve-line-${layout} between`}
                style={{ "--from": a, "--to": b } as CSSProperties}
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1={100 * a} x2={100 * b} y1="0" y2="0">
                  <stop stopColor={`var(--${low})`} />
                  <stop offset="1" stopColor={`var(--${high})`} />
                </linearGradient>
                <path d={piece(a, b)} style={{ stroke: `url(#${gradient})` }} />
              </svg>
            );
          })}

        <div className="mark-word">
          <h2 className="mark-word-name">{isSame ? "One view" : self && lead ? "Two views" : "One mark"}</h2>
          <p className="mark-word-hint">{sentence(marks, chosen, names)}</p>
        </div>

        {marks.map((mark, index) => {
          if (!hasLook(mark.id)) throw new Error(`The design has no look for the mark ${mark.id}`);
          const isTarget = mark.id === target?.markId;
          const isTaken = sides.some((side) => chosen[side] === mark.id);
          const tags = before ? sides.filter((side) => before.chosen[side] === mark.id && chosen[side] !== mark.id) : [];
          return (
            <div
              key={mark.id}
              className="mark-choice on-curve"
              data-at={mark.id}
              data-near={index === near || undefined}
              data-target={isTarget || undefined}
              data-taken={isTaken ? (isSame ? "both" : "one") : undefined}
            >
              {isTarget && (
                <span
                  className="target"
                  aria-hidden="true"
                  onPointerEnter={() => setAtFlag(true)}
                  onPointerLeave={() => setAtFlag(false)}
                >
                  <PlantedTarget />
                </span>
              )}
              <span className="mark-point">
                <MarkIcon id={mark.id} size={27} />
              </span>
              <button
                type="button"
                className="mark-label"
                onPointerEnter={() => setNear(index)}
                onPointerLeave={() => setNear(undefined)}
                onFocus={() => setNear(index)}
                onBlur={() => setNear(undefined)}
                onClick={() => setNear(index)} // Safari does not focus a button on a tap.
                onKeyDown={(e) => e.key === "Escape" && setNear(undefined)}
              >
                <span className="mark-name">{mark.name}</span>
                <span className="sr-only">
                  {shown[mark.id] ? ", shown. " : ", not shown. "}
                  {mark.meaning}. {isTarget && `${target!.levelName} target.`}
                </span>
              </button>
              {before &&
                tags.map((side, i) => (
                  <span key={side} className="before-tag" data-by={side} style={{ "--row": i } as CSSProperties} aria-hidden="true">
                    {before.label}
                  </span>
                ))}
              <p className="tip" aria-hidden="true">
                {mark.meaning}
              </p>
              {isTarget && (
                <p className="target-name" data-open={atFlag || undefined} aria-hidden="true">
                  {target!.levelName} target
                </p>
              )}
            </div>
          );
        })}

        {sides.map((side) => {
          const mark = chosen[side];
          return (
            mark && (
              <span
                key={side}
                className="standing on-curve"
                data-at={mark}
                data-by={side}
                data-together={isSame || undefined}
                data-from={before?.chosen[side] ?? marks[0]!.id}
              >
                <PersonBadge name={names[side]} by={side} />
              </span>
            )
          );
        })}
      </div>
    </div>
  );
}

/** What the two marks say together. It takes no side. */
function sentence(marks: Scale["marks"], { self, lead }: BothMarks, names: { self: string; lead: string }): string {
  if (!self || !lead) return `Only ${self ? names.self : names.lead} marked this skill.`;
  if (self === lead) return `${names.self} and ${names.lead} both chose ${marks.find((m) => m.id === self)!.name}.`;
  const [a, b] = [self, lead].map((id) => hasLook(id) && shown[id]);
  if (a !== b) return "They differ on whether it was shown.";
  return a
    ? "Both saw it shown. They differ on how much conscious effort it took."
    : "Neither saw it shown. They differ on whether it was noticed.";
}
