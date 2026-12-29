// The line answers to the pointer. It swells where the pointer is nearest, more so the closer it comes, and within
// reach of a mark it glides there and opens into a ring around the symbol. Line, swell and ring are one shape.
import { height } from "./curve.ts";

type Point = readonly [x: number, y: number];

/** Change these to change how the line feels. Lengths are in pixels, times in milliseconds. */
const feel = {
  /** From this far away the line starts to answer. */
  reach: 170,
  /** A mark is within reach up to this distance from the line, and this share of the way to the next mark. */
  catchDistance: 90,
  catchShare: 0.34,
  /** How far the swollen line extends to each side, and how long the swell is on both sides, far and near. */
  thickness: 5.2,
  length: [45, 100],
  /** Outer edge of the ring. The marker covers the inside. */
  ring: 21,
  /** How long the swell trails behind the pointer and takes to grow. */
  glide: 95,
  grow: 110,
};

const perMark = 48;

export interface Curve {
  /** The line in pixels, with the same number of points between each two marks */
  points: Point[];
  /** The line with a short extension at both ends, so that the ring can close around the first and last mark */
  path: Point[];
  /** Distance along `path` up to each of its points */
  lengths: number[];
}

/** `marks` says where each mark sits, from 0 (left) to 1 (right). */
export function curve(marks: readonly number[], width: number, tall: number): Curve {
  const points: Point[] = [];
  for (let i = 0; i <= (marks.length - 1) * perMark; i++) {
    const mark = Math.min(Math.floor(i / perMark), marks.length - 2);
    const u = marks[mark]! + (marks[mark + 1]! - marks[mark]!) * (i / perMark - mark);
    points.push([u * width, (1 - height(u)) * tall]);
  }
  const beyond = ([x, y]: Point, [fromX, fromY]: Point): Point => {
    const length = Math.hypot(x - fromX, y - fromY) || 1;
    return [x + ((x - fromX) / length) * 34, y + ((y - fromY) / length) * 34];
  };
  const path = [beyond(points[0]!, points[1]!), ...points, beyond(points.at(-1)!, points.at(-2)!)];
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    lengths.push(lengths[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]));
  }
  return { points, path, lengths };
}

export interface Place {
  /** Nearest place on the line, counted in marks: 1.5 is halfway between the second and the third */
  at: number;
  distance: number;
  /** The mark within reach, if there is one */
  mark: number | undefined;
  /** 0 is out of reach, 1 is on the line. */
  closeness: number;
}

export function nearest({ points }: Curve, x: number, y: number): Place {
  let index = 0;
  let distance = Infinity;
  for (const [i, p] of points.entries()) {
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < distance) [index, distance] = [i, d];
  }
  const at = index / perMark;
  const mark = Math.round(at);
  const caught = Math.abs(at - mark) < feel.catchShare && distance < feel.catchDistance;
  return { at, distance, mark: caught ? mark : undefined, closeness: Math.max(0, 1 - distance / feel.reach) };
}

const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};

/** The swell as the outline of one shape. `size` runs from 0 to 1. No ring opens at the chosen mark, which has its own marker. */
export function outline({ points, path, lengths }: Curve, at: number, size: number, chosen: number | undefined): string {
  if (size < 0.01) return "";
  const last = points.length - 1;
  const position = 1 + Math.max(0, Math.min(last, at * perMark));
  const before = Math.min(Math.floor(position), path.length - 2);
  const middle = lengths[before]! + (lengths[before + 1]! - lengths[before]!) * (position - before);
  const [short, long] = feel.length as [number, number];
  const half = short + (long - short) * size;

  const mark = Math.max(0, Math.min(last / perMark, Math.round(at)));
  const [centerX, centerY] = points[mark * perMark]!;
  const open = mark === chosen ? 0 : smooth(1 - Math.abs(at - mark) / 0.3) * smooth((size - 0.78) / 0.22);
  const radius = 9 + (feel.ring - 9) * open;
  const [start, end] = [lengths[1]!, lengths.at(-2)!];

  const above: string[] = [];
  const below: string[] = [];
  let i = 0;
  for (let along = Math.max(0, middle - half - 60); along <= Math.min(lengths.at(-1)!, middle + half + 60); ) {
    while (i < lengths.length - 2 && lengths[i + 1]! < along) i++;
    const share = (along - lengths[i]!) / (lengths[i + 1]! - lengths[i]!);
    const [a, b] = [path[Math.max(0, i - 1)]!, path[Math.min(path.length - 1, i + 2)]!];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [normalX, normalY] = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
    const x = path[i]![0] + (path[i + 1]![0] - path[i]![0]) * share;
    const y = path[i]![1] + (path[i + 1]![1] - path[i]![1]) * share;

    const away = Math.abs(along - middle);
    const swollen =
      along < start || along > end
        ? -Math.min(Math.abs(along - start), Math.abs(along - end))
        : away < half
          ? (feel.thickness * size * (Math.cos((Math.PI * away) / half) + 1)) / 2
          : 0;
    const toCenter = Math.hypot(x - centerX, y - centerY);
    const ringed = open > 0 && toCenter < radius + 14;

    /** How far the shape extends from the line to one side: the swell and the ring, melted together where they meet */
    const extent = (side: 1 | -1) => {
      if (!ringed) return Math.max(0, swollen);
      const outside = (e: number) => {
        const line = e - swollen;
        const ring = Math.hypot(x + normalX * e * side - centerX, y + normalY * e * side - centerY) - radius;
        const melt = Math.max(0, 12 - Math.abs(line - ring)) / 12;
        return Math.min(line, ring) - melt * melt * 3 * open;
      };
      if (outside(0) >= 0) return 0;
      let [inner, outer] = [0, radius + 8];
      for (let step = 0; step < 10; step++) {
        const e = (inner + outer) / 2;
        if (outside(e) < 0) inner = e;
        else outer = e;
      }
      return inner;
    };
    if (ringed || away < half) {
      const [up, down] = [extent(1), extent(-1)];
      above.push(`${(x + normalX * up).toFixed(1)} ${(y + normalY * up).toFixed(1)}`);
      below.push(`${(x - normalX * down).toFixed(1)} ${(y - normalY * down).toFixed(1)}`);
    }
    along += ringed && toCenter > radius - 5 ? 0.4 : 1.6;
  }
  return above.length > 1 ? `M${above.join("L")}L${below.reverse().join("L")}Z` : "";
}

let waved = false;

/** Moves the swell and draws it into an SVG path. */
export class Swell {
  chosen: number | undefined;
  private at = 0;
  private size = 0;
  private goal = { at: 0, size: 0 };
  private frame = 0;
  private move: (elapsed: number) => boolean = () => false;

  private readonly path: SVGPathElement;
  private readonly curve: () => Curve;

  /** `curve` is asked for on every frame, because the control can change its size. */
  constructor(path: SVGPathElement, curve: () => Curve) {
    this.path = path;
    this.curve = curve;
  }

  /** Glides to a place on the line, counted in marks. With reduced motion there is only the ring, at once. */
  go(at: number, size: number) {
    if (this.still()) {
      this.stop();
      this.at = at;
      this.size = size === 1 ? 1 : 0;
      this.goal = { at, size: this.size };
      return this.draw();
    }
    if (this.size < 0.03 && size) this.at = at; // It starts right where the pointer is.
    this.goal = { at, size };
    this.run((elapsed) => {
      const step = (now: number, goal: number, time: number, near: number) =>
        Math.abs(goal - now) < near ? goal : now + (goal - now) * (1 - Math.exp(-elapsed / time));
      this.at = step(this.at, this.goal.at, feel.glide, 0.003);
      this.size = step(this.size, this.goal.size, feel.grow, 0.01);
      return this.at !== this.goal.at || this.size !== this.goal.size;
    });
  }

  rest() {
    if (this.goal.size) this.go(this.goal.at, 0);
  }

  /** Once per visit a single wave runs along the line, to show that it is alive. */
  wave(marks: number) {
    if (waved || this.still()) return;
    let time = -600;
    this.run((elapsed) => {
      time += elapsed;
      if (time > 0) waved = true;
      const share = Math.max(0, Math.min(1, time / 1300));
      this.at = this.goal.at = share * (marks - 1);
      this.size = 0.75 * Math.sin(Math.PI * share);
      return share < 1;
    });
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Calls `move` on every frame with the time since the last one, as long as it returns true. Replaces what ran before. */
  private run(move: (elapsed: number) => boolean) {
    this.move = move;
    if (this.frame) return;
    let last = performance.now();
    const next = (now: number) => {
      const more = this.move(Math.min(50, Math.max(0, now - last)));
      last = now;
      this.draw();
      this.frame = more ? requestAnimationFrame(next) : 0;
    };
    this.frame = requestAnimationFrame(next);
  }

  private still() {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /** Also from outside, after the control has changed its size */
  draw() {
    this.path.setAttribute("d", outline(this.curve(), this.at, this.size, this.chosen));
    this.path.style.opacity = Math.min(1, 0.15 + 0.85 * this.size).toFixed(3);
  }
}
