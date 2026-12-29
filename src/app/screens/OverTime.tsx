import { markOf, noteOf, ownMark, type AssessmentRecord, type Pair, type SavedRecord } from "../../core/index.ts";
import { PersonBadge } from "../design/components.tsx";
import { FlagIcon, MarkIcon, TargetIcon } from "../design/icons.tsx";
import { hasLook, shown } from "../design/looks.ts";
import { capital, focusOf, monthBefore, monthOf, namesOf, type ComparedSkill } from "../review.ts";

const sides = ["self", "lead"] as const;
/** More would no longer fit side by side, and the conversation is about now. */
const most = 4;

/** One skill in this review and the ones before, with what both wrote then. Folded, so that now comes first. */
export function OverTime(props: {
  skill: ComparedSkill;
  pair: Pair;
  /** Newest first, only those that marked the skill */
  earlier: Pair[];
  saved: SavedRecord[];
  levelName: string;
  isOpen: boolean;
  onToggle: (isOpen: boolean) => void;
}) {
  const { skill, pair, saved, levelName, isOpen, onToggle } = props;
  const earlier = props.earlier.slice(0, most);
  const now = pair.self.assessment.date;
  const { marks } = pair.self.wording.scale;
  const markName = (id: string | undefined) => marks.find((m) => m.id === id)?.name;
  const reviews = [...earlier.toReversed(), pair].map((p) => ({
    date: p.self.assessment.date,
    names: namesOf(p.lead.assessment),
    self: markOf(p.self.assessment, skill.id),
    lead: markOf(p.lead.assessment, skill.id),
  }));

  return (
    <details className="over-time" open={isOpen} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary>
        <span className="label">Over time</span>
        with the notes from {monthBefore(earlier[0]!.self.assessment.date, now)}
        {earlier.length > 1 && " and before"}
      </summary>
      <Track reviews={reviews} markIds={marks.map((m) => m.id)} target={skill.target} />
      <ul className="sr-only">
        {reviews.map((r) => (
          <li key={r.date}>
            {monthOf(r.date)}: {sides.flatMap((side) => (r[side] ? `${r.names[side]} ${markName(r[side])}` : [])).join(", ")}.
          </li>
        ))}
        {skill.target && (
          <li>
            {levelName} target: {markName(skill.target)}.
          </li>
        )}
      </ul>
      <ul className="then">
        {earlier.map((p) => {
          const { date, levelId } = p.self.assessment;
          const step = focusOf(p, saved)?.focus.skills.find((s) => s.skillId === skill.id)?.firstStep;
          const { levels } = p.self.wording.profile;
          return (
            <li key={p.self.id}>
              <p className="label">
                {monthOf(date)}
                {levelId !== pair.self.assessment.levelId && ` · ${levels.find((l) => l.id === levelId)!.name}`}
              </p>
              <div className="then-both">
                {sides.map((side) => (
                  <Then key={side} record={p[side]} name={namesOf(p.lead.assessment)[side]} skillId={skill.id} />
                ))}
              </div>
              {step && <p className="agreed-step">First step you agreed on: {step}</p>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** What one person chose and wrote back then */
function Then({ record, name, skillId }: { record: AssessmentRecord; name: string; skillId: string }) {
  const { assessment, wording } = record;
  const mark = markOf(assessment, skillId);
  const markName = (id: string) => wording.scale.marks.find((m) => m.id === id)!.name;
  const note = noteOf(assessment, skillId);
  const picked = assessment.behaviours.filter((b) => b.skillId === skillId && (b.flag || ownMark(assessment, b)));
  return (
    <div className="then-one">
      <p>
        <PersonBadge name={name} by={assessment.by} />
        <b>{name}</b>
        {mark && hasLook(mark) && <MarkIcon id={mark} size={18} />}
        {mark ? markName(mark) : "Not marked"}
      </p>
      {note && <q>{note}</q>}
      {picked.map((b) => {
        const own = ownMark(assessment, b);
        return (
          <p key={b.behaviourId}>
            {b.flag ? <FlagIcon kind={b.flag} size={14} /> : own && hasLook(own) && <MarkIcon id={own} size={14} />}
            <span>
              <span className="sr-only">{b.flag ? capital(b.flag) : "Differs"}: </span>
              {b.behaviour}
              {own && ` (${markName(own)})`}
              {b.comment && <q>{b.comment}</q>}
            </span>
          </p>
        );
      })}
      {!note && picked.length === 0 && <p className="voice-none">No note.</p>}
    </div>
  );
}

/** Height is the mark. The levels are dotted where a behaviour was not shown and firm where it was, as on the curve. */
function Track(props: { reviews: { date: string; self?: string; lead?: string }[]; markIds: string[]; target: string | undefined }) {
  const { reviews, markIds, target } = props;
  const n = reviews.length;
  const x = (i: number) => (n === 2 ? 84 + i * 146 : 48 + (i * 208) / (n - 1));
  const y = (markId: string) => 56 - markIds.indexOf(markId) * 15.5;
  return (
    <svg className="track" viewBox="0 0 304 84" aria-hidden="true">
      {markIds.map((id) => (
        <g key={id}>
          <path className="track-level" d={`M30 ${y(id)}H284`} strokeDasharray={hasLook(id) && shown[id] ? undefined : ".1 6"} />
          <g transform={`translate(0 ${y(id) - 7})`}>{hasLook(id) && <MarkIcon id={id} size={14} />}</g>
        </g>
      ))}
      {target && (
        <g transform={`translate(284 ${y(target) - 17})`}>
          <TargetIcon size={19} />
        </g>
      )}
      {sides.map((side) => {
        // A little apart, so that neither line hides the other
        const way = reviews.flatMap((r, i) => (r[side] ? `${x(i)} ${y(r[side]) + (side === "self" ? -1.5 : 1.5)}` : []));
        return <path key={side} className="track-way" d={`M${way.join("L")}`} style={{ stroke: `var(--${side})` }} />;
      })}
      {reviews.map(({ date, self, lead }, i) => {
        const aside = self === lead ? 7.5 : 0;
        const right = x(i) + aside;
        return (
          <g key={date}>
            {self && <circle cx={x(i) - aside} cy={y(self)} r="6" fill="var(--self)" />}
            {lead && (
              <rect
                x={right - 5}
                y={y(lead) - 5}
                width="10"
                height="10"
                rx="1.5"
                transform={`rotate(45 ${right} ${y(lead)})`}
                fill="var(--lead)"
              />
            )}
            <text x={x(i)} y="80">
              {monthOf(date).slice(0, 3)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
