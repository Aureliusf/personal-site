// Shared by the miniatures' still markup and the script that animates them.

type Point = readonly [number, number];
type Curve = readonly [Point, Point, Point, Point];

const link = ([x1, y1]: Point, [x2, y2]: Point): Curve => [[x1, y1], [(x1 + x2) / 2, y1], [(x1 + x2) / 2, y2], [x2, y2]];

export function pointOn([a, b, c, d]: Curve, t: number): Point {
  const u = 1 - t;
  const mix = (i: 0 | 1) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i];
  return [mix(0), mix(1)];
}

const agents = [20, 60, 100, 140, 180];
const inputs = [40, 100, 160].map((y) => link([4, y], [164, 100]));
const outputs = agents.map((y) => link([216, 100], [434, y]));

export const GATEWAY = {
  agents,
  inputs,
  outputs,
  path: ([a, b, c, d]: Curve) => `M${a}C${b} ${c} ${d}`,
  still: [...inputs, ...outputs].flatMap((curve, i) => [0.12, 0.34, 0.58, 0.81].map((t) => pointOn(curve, (t + i * 0.047) % 1))),
};
