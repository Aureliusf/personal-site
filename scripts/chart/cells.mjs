// Where the bars of the current may stand: a square grid over the water of the chart, clear of the shore and the jetties. Runs at build time only.

const inside = (rings, x, y) => rings.reduce((odd, ring) => {
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}, false);
/** Distance from a point to a set of lines. */
const away = (lines, x, y) => {
  let least = Infinity;
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], dx = bx - ax, dy = by - ay;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    least = Math.min(least, Math.hypot(ax + t * dx - x, ay + t * dy - y));
  }
  return least;
};

const coast = (chart) => [...chart.land.map((ring) => [...ring, ring[0]]), ...chart.jetties];

/** Fails the build when a lane comes closer than `room` to land or a jetty, or when the pin is not on its lane or has land
 * or a jetty under its `size`. `turns` are the bends at the left end of the
 * lanes as they lie on the chart, one list of points for each lane and each size of window. */
export function keepAfloat(chart, turns, room = 2, size = 9) {
  const shore = coast(chart), [px, py] = chart.pin;
  // Written so that a point that is not a number fails too.
  if (!(away([chart.tracks[chart.lane - 1] ?? []], px, py) < 0.1)) throw new Error(`the pin is not on lane ${chart.lane}`);
  if (inside(chart.land, px, py) || !(away(shore, px, py) > size)) throw new Error('the pin touches land or a jetty');
  const all = [...chart.tracks.map((line, k) => [`lane ${k + 1}`, line]), ...turns];
  for (const [name, line] of all) for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], n = Math.ceil(Math.hypot(bx - ax, by - ay));
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / (n || 1), y = ay + ((by - ay) * k) / (n || 1);
      // Beyond the sheet there is no drawing to run into.
      if (x < chart.reach[0] || x > chart.reach[1] || !Number.isFinite(x + y)) { if (Number.isFinite(x + y)) continue; throw new Error(`${name} has a point that is not a number`); }
      const dry = inside(chart.land, x, y) || away(shore, x, y) < room;
      if (dry) throw new Error(`${name} runs aground at ${x.toFixed(1)}, ${y.toFixed(1)} on the chart: move the route in scripts/chart/strip.json`);
    }
  }
}

/** The cells as runs along each row: how many are left out, how many stand, and so on. `reach` is the room a bar needs from its
 * middle whichever way it lies. What the page itself leaves out, near words and lines, src/scripts/page.mjs decides. */
export function cells(chart, { pitch, from, to, reach }) {
  const [up, down] = chart.over, top = -Math.floor(up / pitch) * pitch + 6, cols = Math.floor((to - from) / pitch), rows = Math.floor((136 + down - top) / pitch), shore = coast(chart);
  const stands = (x, y) => !inside(chart.land, x, y) && away(shore, x, y) > reach;
  const row = (r) => {
    const runs = [0]; let on = false;
    for (let c = 0; c < cols; c++) { const now = stands(from + (c + 0.5) * pitch, top + (r + 0.5) * pitch); if (now !== on) { runs.push(0); on = now; } runs[runs.length - 1]++; }
    return runs;
  };
  return { pitch, from, top, rows: Array.from({ length: rows }, (_, r) => row(r)) };
}
