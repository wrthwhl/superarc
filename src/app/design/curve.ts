// The S-curve behind the four marks, as paths in a box of 100 by 100 that CSS stretches to the size of the control.
// mark-control.css places the marks with the same function, so change both together. A browser test compares them.

/** Height of the curve at u, both from 0 to 1. A logistic function, steepest in the middle. */
export function height(u: number): number {
  const logistic = (x: number) => 1 / (1 + Math.exp(4 - 8 * x));
  return (logistic(u) - logistic(0)) / (logistic(1) - logistic(0));
}

/** Where the four marks sit, from 0 (left) to 1 (right), as in mark-control.css */
export const places = {
  narrow: [0, 0.28, 0.72, 1],
  wide: [0, 1 / 3, 2 / 3, 1],
} as const;

/** One piece of the curve, from `a` to `b`. */
export function piece(a: number, b: number): string {
  const point = (u: number) => `${(100 * u).toFixed(2)} ${(100 - 100 * height(u)).toFixed(2)}`;
  const parts = Math.max(1, Math.ceil((b - a) * 60));
  return "M" + Array.from({ length: parts + 1 }, (_, i) => point(a + ((b - a) * i) / parts)).join("L");
}

export interface Stroke {
  d: string;
  /** 0 is a faint dot, "not shown". 1 is the firm line, "shown". */
  shown: number;
}

/**
 * Cuts the curve into strokes: dots up to `from`, dots that grow into dashes up to `to`, then one firm line.
 * Width and height are the usual size on screen in pixels. They keep the dots even where the line is steep.
 */
export function strokes(from: number, to: number, box: { width: number; height: number }): Stroke[] {
  const steps = 600;
  const lengths = [0]; // distance along the line up to each step
  for (let i = 1; i <= steps; i++) {
    const rise = (height(i / steps) - height((i - 1) / steps)) * box.height;
    lengths.push(lengths[i - 1]! + Math.hypot(box.width / steps, rise));
  }
  const at = (length: number) => lengths.findIndex((l) => l >= length) / steps;

  const start = lengths[Math.round(from * steps)]!;
  const end = lengths[Math.round(to * steps)]!;
  const result: Stroke[] = [];
  let dots = "";
  for (let x = 0; x < end - 6; ) {
    const shown = Math.max(0, (x - start) / (end - start));
    const length = 30 * shown ** 1.6;
    const d = piece(at(x), at(Math.min(x + length, end)));
    if (shown === 0) dots += d;
    else result.push({ d, shown });
    x += length + 9.5 - 2.5 * shown;
  }
  return [{ d: dots, shown: 0 }, ...result, { d: piece(to, 1), shown: 1 }];
}
