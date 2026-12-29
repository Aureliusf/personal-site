// A small sailing boat. It comes in from the open sea along a lane, goes through the cut, round the bend and down the margin to
// the first port, lies there a while and sails back out.
import { ease } from './page.mjs';

/** Pixels a second: on its own. */
const PACE = 10;
/** Seconds: at the port and out of sight at sea. */
const PORT = 24, AWAY = 5;
/** The most it turns in a second. */
const HELM = 1.1;

const nearer = (a) => Math.atan2(Math.sin(a), Math.cos(a));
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

/** Which parts of the page a boat can cross, in squares, and the way from one point to another across them. */
function sea(page, land, stones, lane, free) {
  const size = 5, w = Math.ceil(page.wide / size), h = Math.ceil(page.high / size), sheet = document.createElement('canvas'), pen = sheet.getContext('2d', { willReadFrequently: true });
  sheet.width = w; sheet.height = h;
  // Everything dry is filled in, and grown by the room a boat needs.
  for (const [a, b, c, d] of page.rects) pen.fillRect((a - 13) / size, (b - 13) / size, (c - a + 26) / size, (d - b + 26) / size);
  pen.setTransform(page.unit / size, 0, 0, page.unit / size, page.left / size, page.top / size); pen.lineWidth = Math.max(19, 17 * Math.min(1, page.unit)) / page.unit; pen.lineJoin = 'round';
  const [ground, rocks] = [new Path2D(land), new Path2D(stones)]; pen.fill(ground, 'evenodd'); pen.stroke(ground); pen.stroke(rocks);
  const dots = pen.getImageData(0, 0, w, h).data, wet = new Uint8Array(w * h);
  for (let i = 0; i < wet.length; i++) { const x = ((i % w) + 0.5) * size, y = (Math.floor(i / w) + 0.5) * size; wet[i] = +(dots[i * 4 + 3] < 60 && x > 12 && x < page.end - 12 && page.water(x, y) > 0.06); }
  const cell = (x, y) => { const c = Math.floor(x / size), r = Math.floor(y / size); return c >= 0 && r >= 0 && c < w && r < h ? r * w + c : -1; };
  // The lane itself is always good water, narrow as it is in places.
  for (let s = 0; s <= free; s += 2) { const [x, y] = lane.at(s); const i = cell(x, y); if (i >= 0 && x < page.end - 12) wet[i] = 1; }
  const open = (x, y) => { const i = cell(x, y); return i >= 0 && !!wet[i]; };
  const straight = ([ax, ay], [bx, by]) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2); for (let k = 0; k <= n; k++) if (!open(ax + ((bx - ax) * k) / (n || 1), ay + ((by - ay) * k) / (n || 1))) return false; return true; };
  /** The way over the water, or nothing when there is none. */
  const way = (from, to) => {
    const a = cell(...from), b = cell(...to); if (a < 0 || b < 0 || !wet[a] || !wet[b]) return;
    const cost = new Float32Array(wet.length).fill(Infinity), back = new Int32Array(wet.length).fill(-1), rings = [[a]], left = (i) => Math.hypot((i % w) - (b % w), Math.floor(i / w) - Math.floor(b / w)); cost[a] = 0;
    // Squares wait in order of the least length of a way through them, in steps of one.
    const base = left(a), done = new Uint8Array(wet.length);
    for (let ring = 0; ring < rings.length && !done[b]; ring++) for (let k = 0; k < (rings[ring]?.length ?? 0); k++) {
      const i = rings[ring][k]; if (done[i]) continue; done[i] = 1; if (i === b) break;
      const c = i % w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = i + dy * w + dx; if ((!dx && !dy) || c + dx < 0 || c + dx >= w || j < 0 || j >= wet.length || !wet[j] || done[j]) continue;
        const next = cost[i] + (dx && dy ? Math.SQRT2 : 1); if (next < cost[j] - 1e-4) { cost[j] = next; back[j] = i; const at = Math.max(ring, Math.floor(next + left(j) - base)); (rings[at] ??= []).push(j); }
      }
    }
    if (!done[b]) return;
    const steps = [to]; for (let i = back[b]; i >= 0 && i !== a; i = back[i]) steps.push([((i % w) + 0.5) * size, (Math.floor(i / w) + 0.5) * size]); steps.push(from); steps.reverse();
    // Straight wherever the water allows it, then with its corners rounded, wherever the water allows that.
    let pulled = [steps[0]]; for (let i = 0; i < steps.length - 1;) { let j = steps.length - 1; while (j > i + 1 && !straight(steps[i], steps[j])) j--; pulled.push(steps[j]); i = j; }
    for (let round = 0; round < 4; round++) {
      const next = [pulled[0]]; for (let i = 0; i < pulled.length - 1; i++) { const [[px, py], [qx, qy]] = [pulled[i], pulled[i + 1]]; if (i) next.push([px * 0.75 + qx * 0.25, py * 0.75 + qy * 0.25]); if (i < pulled.length - 2) next.push([px * 0.25 + qx * 0.75, py * 0.25 + qy * 0.75]); } next.push(pulled.at(-1));
      if (next.some((p, i) => i && !straight(next[i - 1], p))) break; pulled = next;
    }
    return track(pulled);
  };
  return { open, way, straight };
}

/** `lanes` are the lane it comes in by and the one that leads to the first port, on the chart; `bend` is the drawn turn of the second. */
export function sailor(boat, lanes, start, { bend, land, stones }) {
  let page, lane, water, free = 0, s = 0, way = 0, leg = 'in', rest = 0, x = 0, y = 0, speed = 0;

  const measure = (looked) => {
    const first = !page, was = lane && s / lane.long; page = looked; water = null;
    const { unit, left, top, box, end } = page, at = bend.getScreenCTM(), long = bend.getTotalLength(), points = [];
    const turned = Array.from({ length: 41 }, (_, i) => { const p = bend.getPointAtLength(long * (1 - i / 40)).matrixTransform(at); return [p.x - box.left, p.y - box.top]; });
    // In by one lane, and across to the other over the quiet water west of the cut.
    const last = Math.max((turned[0][0] - left) / unit, -230), change = Math.min(150, -70 - last);
    for (let ux = (end + 20 - left) / unit; ux > (turned[0][0] - left) / unit; ux -= 4) { const over = ease((-50 - ux) / change); points.push([left + ux * unit, top + unit * (level(lanes[0], ux) * (1 - over) + level(lanes[1], ux) * over)]); }
    points.push(...turned);
    // Down the margin to the port: the nearest strand that goes on from where the bend ends.
    const [bx, by] = turned.at(-1), strands = [...document.querySelectorAll('.strand svg path')].map((one) => { const m = one.getScreenCTM(), n = one.getTotalLength(); return Array.from({ length: 21 }, (_, i) => { const p = one.getPointAtLength((n * i) / 20).matrixTransform(m); return [p.x - box.left, p.y - box.top]; }); });
    const port = strands.filter((one) => Math.abs(one[0][0] - bx) < 4 && one.at(-1)[1] > by).sort((a, b) => a[0][1] - b[0][1])[0];
    if (port) points.push(...port.filter(([, py]) => py > by));
    const whole = track(points); lane = port ? track(Array.from({ length: Math.ceil((whole.long - 13) / 3) }, (_, i) => whole.at(i * 3))) : whole;
    // From here on out the boat may leave its lane.
    free = lane.nearest(turned[0][0] + 30, top + unit * level(lanes[1], (turned[0][0] + 30 - left) / unit));
    if (first) { s = lane.nearest(left + start * unit, top + unit * level(lanes[0], start)); way = lane.way(s); } else s = Math.min(1, was) * lane.long;
    [x, y] = lane.at(s); show();
  };
  const show = () => { boat.style.transform = `translate(${(x - page.left).toFixed(2)}px, ${(y - page.top).toFixed(2)}px) rotate(${((way * 180) / Math.PI).toFixed(1)}deg)`; boat.style.opacity = ease((page.end - 6 - x) / 110).toFixed(3); };
  /** Turns toward a heading, and says how much of its speed the boat has while it does. */
  const steer = (to, gone) => { const off = nearer(to - way), most = HELM * gone; way += Math.min(most, Math.max(-most, off)); return Math.max(0.06, Math.cos(Math.min(1.5, Math.abs(off)))); };
  /** The water as it is on this page: worked out when something first asks for it. */
  const seek = () => (water ??= sea(page, land, stones, lane, free));

  /** Moves on by `gone` seconds. */
  const step = (gone) => {
    const pace = PACE * page.unit ** 0.5;
    let moving = false; const go = (to, much = 1) => { speed += (pace * steer(to, gone) * much - speed) * Math.min(1, gone * 1.5); moving = true; return speed * gone; };
    if (leg === 'in') { s = Math.min(lane.long, s + go(lane.way(s), Math.min(1, 0.15 + (lane.long - s) / 40))); if (s >= lane.long) { leg = 'port'; rest = PORT; } }
    else if (leg === 'out') { s = Math.max(0, s - go(lane.way(s) + Math.PI)); if (!s) { leg = 'away'; rest = AWAY; } }
    else if ((rest -= gone) <= 0) {
      if (leg === 'port') leg = 'out';
      else if (leg === 'away') { leg = 'in'; way = lane.way(0); }
    }
    if (!moving) speed *= Math.exp(-gone * 2);
    [x, y] = lane.at(s);
    show();
    return { x, y, way, speed };
  };
  return { measure, step, sea: seek };
}
