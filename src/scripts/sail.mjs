// Lines to sail along: the lanes as they lie on the chart, and any line of points with its length and heading.

/** The lane's height at `x`, on the chart. */
export function level(lane, x) {
  const i = Math.min(lane.length - 2, Math.max(0, lane.findIndex(([at]) => at > x) - 1)), [a, b] = [lane[i], lane[i + 1]];
  return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
}
/** Where the boat stands still, on the chart: its lane's point at `x`, and the way in, in degrees clockwise from east. */
export const spot = (lane, x) => [x, level(lane, x), (Math.atan2(level(lane, x - 4) - level(lane, x + 4), -8) * 180) / Math.PI];

/** A line of points as a track with a length. */
export function track(points) {
  const kept = points.filter((p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > 0.01), far = [0];
  for (let i = 1; i < kept.length; i++) far.push(far[i - 1] + Math.hypot(kept[i][0] - kept[i - 1][0], kept[i][1] - kept[i - 1][1]));
  const long = far.at(-1), at = (s) => {
    let a = 0, b = kept.length - 1; if (!b) return kept[0];
    while (b - a > 1) { const m = (a + b) >> 1; if (far[m] > s) b = m; else a = m; }
    const f = Math.min(1, Math.max(0, (s - far[a]) / (far[b] - far[a]))); return [kept[a][0] + (kept[b][0] - kept[a][0]) * f, kept[a][1] + (kept[b][1] - kept[a][1]) * f];
  };
  // The heading is taken over a boat's length, so that it turns smoothly.
  const way = (s) => { const [p, q] = [at(Math.max(0, s - 6)), at(Math.min(long, s + 6))]; return Math.atan2(q[1] - p[1], q[0] - p[0]); };
  const nearest = (x, y, to = long) => { let best = 0, least = Infinity; for (let s = 0; s <= to; s += 4) { const [a, b] = at(s), d = Math.hypot(a - x, b - y); if (d < least) { least = d; best = s; } } return best; };
  return { long, at, way, nearest };
}
