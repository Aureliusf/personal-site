// The Optimists. Small real meshes, sailed round two orange buoys and drawn twice into one texture:
// upright in the top half, mirrored in the bottom half. The main shader lays the first over the
// scene and reads the second through the ripples, so the reflections belong to the same water.
//
// The world is in metres: x right, y up, z away from us, with the eye 1.5 m above the sea once the page is at rest.
// Everything is worked out from the time alone, so any moment can be drawn on its own.
import type { Look } from './palette';

export interface View {
  aspect: number;
  /** Horizon at rest plus scroll, in screen heights. */
  hy: number;
  /** 0 on a phone, 1 on a wide screen. */
  wide: number;
  time: number;
  /** Direction of the sun or moon, seen from the boats. */
  lamp: number[];
  look: Look;
  /** Where the coast stands: centre in screen heights, and scale across and up. */
  coast: [number, number, number];
  /** How dark it is, 0 to 1. Lanterns and windows come on. */
  dark: number;
  /** How high the eye is over the sea. It comes down as the page arrives, and the boats rise to meet it. */
  eye: number;
}

/** Height of the drawn bands. */
export const BAND = 0.42;
/** Height of the eye when the page has come to rest, in metres. */
export const EYE = 1.5;
/** How far under the horizon the two bands start. From higher up, everything on the water stands lower. */
export const reach = (eye: number): [number, number] => [0.16 + (eye - EYE) * 0.07, BAND + (eye - EYE) * 0.022];

type V3 = [number, number, number];
const { cos, sin, hypot, max, min, PI, abs, sqrt, tanh } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// ---- The boat ------------------------------------------------------------------------------
// Boat space: x forward, y up from the waterline, z to starboard. Eleven floats a vertex:
// position, normal, colour, kind. Two more carry the place on the sail or the ribbon.

const KIND = { solid: 0, team: 1, sail: 2, spar: 3, kid: 4, vest: 5, foam: 6, lamp: 7, buoy: 8, inside: 9, sprit: 10 };
const FLOATS = 12;
const MAST = 0.74;
/** The sail's corners in its own plane: metres aft of the mast, metres above the water. */
const TACK = [0.035, 0.89], THROAT = [0.035, 2.63], PEAK = [1.02, 3.46], CLEW = [1.97, 0.94];
/** The sprit starts low on the mast, just ahead of it, and ends at the peak. */
const HEEL = [-0.07, 1.36];

class Mesh {
  data: number[] = [];
  vertex(p: V3, n: V3, c: V3, kind: number, u = 0, v = 0) {
    this.data.push(...p, ...n, ...c, kind, u, v);
  }
  quad(a: V3, b: V3, c: V3, d: V3, colour: V3, kind = KIND.solid) {
    const u = b.map((v, i) => v - a[i]), w = d.map((v, i) => v - a[i]);
    const n: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = hypot(...n) || 1;
    for (const p of [a, b, c, a, c, d]) this.vertex(p, n.map((v) => v / l) as V3, colour, kind);
  }
  /** A tapered round bar. */
  bar(a: V3, b: V3, r0: number, r1: number, colour: V3, kind: number) {
    const d = b.map((v, i) => v - a[i]), l = hypot(...d);
    const t = d.map((v) => v / l), s = abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]];
    const ul = hypot(...u); u.forEach((v, i) => (u[i] = v / ul));
    const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    const ring = (o: V3, r: number, k: number): [V3, V3] => {
      const n = [0, 1, 2].map((i) => cos((k * PI) / 3) * u[i] + sin((k * PI) / 3) * w[i]) as V3;
      return [o.map((v, i) => v + n[i] * r) as V3, n];
    };
    for (let k = 0; k < 6; k++) {
      const [a0, n0] = ring(a, r0, k), [a1, n1] = ring(a, r0, k + 1), [b0] = ring(b, r1, k), [b1] = ring(b, r1, k + 1);
      for (const [p, n] of [[a0, n0], [a1, n1], [b1, n1], [a0, n0], [b1, n1], [b0, n0]] as [V3, V3][]) this.vertex(p, n, colour, kind);
    }
  }
  /** An egg with its long axis tilted in the x, y plane and leaning to z. */
  egg(o: V3, r: V3, colour: V3, kind: number, tilt = 0, detail = 10) {
    const at = (i: number, j: number): [V3, V3] => {
      const a = (i / detail) * PI, b = (j / detail) * 2 * PI;
      const n = [sin(a) * cos(b), cos(a), sin(a) * sin(b)];
      const turn = (v: number[]): V3 => [v[0] * cos(tilt) + v[1] * sin(tilt), v[1] * cos(tilt) - v[0] * sin(tilt), v[2]];
      const m = turn(n.map((v, k) => v / r[k])), l = hypot(...m);
      return [turn(n.map((v, k) => v * r[k])).map((v, k) => v + o[k]) as V3, m.map((v) => v / l) as V3];
    };
    for (let i = 0; i < detail; i++) for (let j = 0; j < detail; j++) {
      for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) this.vertex(...at(a, b), colour, kind);
    }
  }
}

function boat() {
  const m = new Mesh();
  const WHITE: V3 = [0.86, 0.87, 0.86], INSIDE: V3 = [0.5, 0.53, 0.55], WOOD: V3 = [0.5, 0.26, 0.09], METAL: V3 = [0.4, 0.42, 0.44];
  // Hull sections from the stern to the flat bow: x, half beam at the top and the bottom, height of each.
  const N = 14;
  const section = (i: number) => {
    const t = i / N, x = mix(-1.15, 1.13, t), beam = mix(0.45, 0.29, t) + 0.55 * t * (1 - t) + 0.16 * sin(t * PI);
    return { x, beam, foot: beam * 0.84, low: -0.1 + 0.05 * (1 - t) ** 4 + 0.27 * t ** 3.2, top: 0.32 + 0.12 * t * t };
  };
  const lip = (q: ReturnType<typeof section>, last: boolean) => q.x + (last ? 0.08 : 0);
  // The outside comes first. Where it is under water it still hides the inside, see the shader.
  for (let i = 0; i < N; i++) {
    const a = section(i), b = section(i + 1), end = i === N - 1;
    for (const s of [-1, 1]) {
      const low = (q: typeof a): V3 => [q.x, q.low, s * q.foot];
      const side = (q: typeof a, k: number, last: boolean): V3 => [mix(q.x, lip(q, last), k), mix(q.low, q.top, k), s * mix(q.foot, q.beam, k)];
      m.quad(low(a), low(b), side(b, 0.76, end), side(a, 0.76, false), WHITE);
      m.quad(side(a, 0.76, false), side(b, 0.76, end), side(b, 1, end), side(a, 1, false), WHITE, KIND.team);
    }
    m.quad([a.x, a.low, -a.foot], [a.x, a.low, a.foot], [b.x, b.low, b.foot], [b.x, b.low, -b.foot], WHITE);
  }
  for (const [i, lean] of [[0, 0], [N, 0.08]]) {
    const q = section(i);
    m.quad([q.x, q.low, -q.foot], [q.x, q.low, q.foot], [q.x + lean, q.top + 0.012, q.beam + 0.02], [q.x + lean, q.top + 0.012, -q.beam - 0.02], WHITE);
  }
  for (let i = 0; i < N; i++) {
    const a = section(i), b = section(i + 1), end = i === N - 1;
    for (const s of [-1, 1]) {
      const rim = (q: typeof a, w: number, last: boolean, y = q.top + 0.012): V3 => [lip(q, last), y, s * (q.beam + w)];
      const floor = (q: typeof a): V3 => [q.x, q.low + 0.06, s * q.foot * 0.94];
      m.quad(rim(a, 0.025, false), rim(b, 0.025, end), rim(b, -0.045, end), rim(a, -0.045, false), WHITE);
      m.quad(rim(a, 0.025, false), rim(b, 0.025, end), rim(b, 0.025, end, b.top - 0.03), rim(a, 0.025, false, a.top - 0.03), WHITE);
      m.quad(rim(a, -0.045, false), rim(b, -0.045, end), floor(b), floor(a), INSIDE, KIND.inside);
    }
    m.quad([a.x, a.low + 0.06, -a.foot], [a.x, a.low + 0.06, a.foot], [b.x, b.low + 0.06, b.foot], [b.x, b.low + 0.06, -b.foot], INSIDE, KIND.inside);
  }
  // Mast thwart, rudder and tiller.
  m.quad([0.64, 0.33, -0.44], [0.86, 0.35, -0.38], [0.86, 0.35, 0.38], [0.64, 0.33, 0.44], WOOD);
  m.quad([-1.2, 0.36, 0], [-1.42, 0.33, 0], [-1.5, -0.4, 0], [-1.24, -0.4, 0], WOOD);
  m.bar([-1.25, 0.37, 0], [-0.6, 0.38, 0], 0.018, 0.014, WOOD, KIND.solid);
  m.bar([MAST, 0.1, 0], [MAST, 2.67, 0], 0.026, 0.022, METAL, KIND.solid);

  // The sail, in its own plane: x is metres aft of the mast, z the depth of the curve, which the
  // vertex shader turns to leeward. The normal's x and y hold the slope of that curve.
  const G = 20;
  const spritX = PEAK[0] - HEEL[0], spritY = PEAK[1] - HEEL[1], spritL = hypot(spritX, spritY);
  const cloth = (i: number, j: number) => {
    const u = i / G, v = j / G;
    const p = [0, 1].map((k) => mix(mix(TACK[k], CLEW[k], u), mix(THROAT[k], PEAK[k], u), v));
    p[0] += 0.05 * sin(v * PI) * u;
    const chord = mix(1.95, 1.28, v), full = 0.36 * (0.45 + 0.55 * sin(min(1, v * 1.15 + 0.12) * PI * 0.8));
    // The sprit holds the cloth back along its length, which is the crease an Optimist's sail has.
    const away = ((p[0] - HEEL[0]) * spritY - (p[1] - HEEL[1]) * spritX) / spritL;
    return { p, u, v, off: chord * full * max(0, u) ** 0.75 * (1 - u) * 1.35 * (1 - 0.62 * Math.exp(-((away / 0.2) ** 2))) };
  };
  const point = (i: number, j: number) => {
    const o = cloth(i, j), e = 0.02;
    const du = (cloth(i + e, j).off - cloth(i - (i ? e : 0), j).off) / (cloth(i + e, j).p[0] - cloth(i - (i ? e : 0), j).p[0]);
    const dv = (cloth(i, j + e).off - cloth(i, j - e).off) / (cloth(i, j + e).p[1] - cloth(i, j - e).p[1]);
    m.vertex([o.p[0], o.p[1], o.off], [du, dv, 1], [0.93, 0.93, 0.9], KIND.sail, o.u, o.v);
  };
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) point(i + a, j + b);
  m.bar([0.02, 0.84, 0], [2.02, 0.87, 0], 0.022, 0.02, METAL, KIND.spar);
  // The sprit is laid on the cloth itself: each ring carries the depth of the sail under it, and the
  // shader bends and twists both by the same rule, so they cannot part on any heading.
  const depth = (x: number, y: number) => {
    let u = 0, v = 0;
    for (let k = 0; k < 12; k++) {
      const { p } = cloth(u * G, v * G), top = mix(THROAT[1], PEAK[1], u), low = mix(TACK[1], CLEW[1], u);
      u = max(0, min(1, u + (x - p[0]) / mix(CLEW[0] - TACK[0], PEAK[0] - THROAT[0], v)));
      v = max(0, min(1, v + (y - p[1]) / (top - low)));
    }
    return cloth(u * G, v * G).off;
  };
  const R = 0.017, RINGS = 24;
  const ring = (i: number, k: number) => {
    const t = i / RINGS, a = (k * PI) / 3, x = HEEL[0] + spritX * t, y = HEEL[1] + spritY * t;
    // Clear of the mast at the foot, then down on to the cloth.
    const z = mix(0.05, R + 0.014, min(1, t / 0.2));
    const n: V3 = [(cos(a) * spritY) / spritL, (-cos(a) * spritX) / spritL, sin(a)];
    m.vertex([x + n[0] * R, y + n[1] * R, z + n[2] * R], n, METAL, KIND.sprit, x > TACK[0] ? depth(x, y) : 0, y);
  };
  for (let i = 0; i < RINGS; i++) for (let k = 0; k < 6; k++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) ring(i + a, k + b);
  // The sheet. Its foot stays on the centreline ahead of the kid while the boom swings.
  m.bar([0.66, 0.84, 0], [0.56, 0, 0], 0.007, 0.007, METAL, KIND.spar);

  // The kid, sitting on the floor with their legs across the boat. y = 0 is the seat, x = 0 their
  // middle, and -z the way they face. The same both ways round, because the shader turns them.
  const SKIN: V3 = [0.62, 0.36, 0.23], DARK: V3 = [0.05, 0.07, 0.12], HAIR: V3 = [0.1, 0.05, 0.025];
  m.egg([0, 0.29, 0.02], [0.14, 0.27, 0.125], [1, 1, 1], KIND.vest);
  m.egg([0, 0.655, -0.02], [0.09, 0.115, 0.092], SKIN, KIND.kid);
  m.egg([0, 0.705, 0.005], [0.102, 0.09, 0.105], HAIR, KIND.kid);
  for (const s of [-1, 1]) {
    m.bar([s * 0.09, 0.08, 0], [s * 0.1, 0.2, -0.24], 0.075, 0.06, DARK, KIND.kid);
    m.bar([s * 0.1, 0.2, -0.24], [s * 0.1, 0.04, -0.4], 0.058, 0.042, DARK, KIND.kid);
    m.bar([s * 0.12, 0.45, 0], [s * 0.21, 0.31, -0.12], 0.05, 0.04, DARK, KIND.kid);
    m.bar([s * 0.21, 0.31, -0.12], [s * 0.27, 0.38, -0.28], 0.038, 0.032, SKIN, KIND.kid);
  }
  return new Float32Array(m.data);
}

/** An inflated vinyl ball sitting in a black collar at the waterline. */
const BALL = 0.58;
function buoy() {
  const m = new Mesh();
  const UP = 0.45, SIDES = 32, BANDS = 18, RED: V3 = [0.93, 0.085, 0.012], BLACK: V3 = [0.018, 0.02, 0.024];
  const lathe = (rows: { y: number; w: number; up: number }[], colour: V3) => {
    for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < SIDES; k++) for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const { y, w, up } = rows[r + i], a = ((k + j) / SIDES) * 2 * PI, out = sqrt(max(0, 1 - up * up));
      m.vertex([cos(a) * w, y, sin(a) * w], [cos(a) * out, up, sin(a) * out], colour, KIND.buoy, (k + j) / SIDES, y);
    }
  };
  lathe(Array.from({ length: BANDS + 1 }, (_, i) => {
    const a = (i / BANDS) * PI;
    return { y: UP - cos(a) * BALL, w: sin(a) * BALL, up: -cos(a) };
  }), RED);
  lathe([[-0.12, 0.41, 0], [0.05, 0.435, 0], [0.085, 0.43, 0.7], [0.1, 0.4, 1], [0.1, 0.36, 1]].map(([y, w, up]) => ({ y, w, up })), BLACK);
  // The plug on top.
  lathe([[UP + BALL - 0.01, 0.05, 0], [UP + BALL + 0.03, 0.045, 0.5], [UP + BALL + 0.035, 0, 1]].map(([y, w, up]) => ({ y, w, up })), BLACK);
  return new Float32Array(m.data);
}

// ---- The course ----------------------------------------------------------------------------
// Down past us with the wind on the quarter, gybe round the near buoy, run away, harden up along the
// shore, tack round the far buoy and come back. The wind blows from behind our left shoulder.

/** Metres a second on a straight leg. */
const SPEED = 1.15;
const WIND = [Math.SQRT1_2, Math.SQRT1_2];
const STEPS = 480;
/** From the boats' track to the middle of a buoy. The boom reaches 1.95 m out on a run, and the buoy is 0.58 m round. */
const CLEAR = 2.96;
/** From the boats' track to the edge of the picture. */
const ROOM = 2.5;

interface Course {
  at: (s: number) => [number, number];
  /** How far round a boat is after so many seconds, and how long a round takes. */
  after: (t: number) => number;
  lap: number;
  marks: [number, number][];
}

function course(w: number, wide: number, near: number, far: number): Course {
  // Corners: share of the screen's width from the middle, and distance.
  const x = (share: number, z: number): [number, number] => {
    // A whole boat with its boom out has to fit between the course and the edge of the picture.
    const most = max(0.5, (w * z) / 2 - ROOM);
    return [max(-most, min(most, share * w * z)), z];
  };
  const corners = [x(mix(-0.52, -0.4, wide), near), x(mix(0.3, 0.3, wide), near * 1.03), x(mix(0.36, 0.36, wide), far * 0.94), x(mix(-0.32, -0.3, wide), far)];
  const radius = [mix(2.4, 4, wide), mix(1.7, 2.2, wide), mix(2.4, 5, wide), mix(1.8, 2.4, wide)];
  const path: [number, number][] = [], marks: [number, number][] = [];
  corners.forEach((c, i) => {
    const p = corners[(i + 3) % 4], n = corners[(i + 1) % 4];
    const a = [p[0] - c[0], p[1] - c[1]], b = [n[0] - c[0], n[1] - c[1]], la = hypot(a[0], a[1]), lb = hypot(b[0], b[1]);
    const cut = min(radius[i] * 1.25, la * 0.45, lb * 0.45);
    const from = [c[0] + (a[0] / la) * cut, c[1] + (a[1] / la) * cut], to = [c[0] + (b[0] / lb) * cut, c[1] + (b[1] / lb) * cut];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      path.push([0, 1].map((j) => (1 - t) ** 2 * from[j] + 2 * t * (1 - t) * c[j] + t * t * to[j]) as [number, number]);
    }
    if (i % 2) {
      const l = hypot(a[0] / la + b[0] / lb, a[1] / la + b[1] / lb);
      const at = (inside: number) => [0, 1].map((j) => c[j] + ((a[j] / la + b[j] / lb) / l) * inside) as [number, number];
      // In a tight corner both legs run past the buoy, so it moves in until they clear it too.
      const off = (m: number[], u: number[]) => abs((m[0] - c[0]) * u[1] - (m[1] - c[1]) * u[0]);
      let inside = cut * 0.35 + CLEAR;
      while (inside < min(la, lb) / 2 && min(off(at(inside), a) / la, off(at(inside), b) / lb) < CLEAR) inside += 0.1;
      marks.push(at(inside));
    }
  });
  // Even steps along the path.
  const lengths = path.map((p, i) => hypot(path[(i + 1) % path.length][0] - p[0], path[(i + 1) % path.length][1] - p[1]));
  const length = lengths.reduce((a, b) => a + b);
  const even: [number, number][] = [];
  for (let k = 0, i = 0, done = 0; k < STEPS; k++) {
    const s = (k / STEPS) * length;
    while (done + lengths[i] < s) done += lengths[i++];
    const t = lengths[i] ? (s - done) / lengths[i] : 0, q = path[(i + 1) % path.length];
    even.push([mix(path[i][0], q[0], t), mix(path[i][1], q[1], t)]);
  }
  const at = (s: number): [number, number] => {
    const k = (((s / length) % 1) + 1) % 1 * STEPS, i = k | 0, t = k - i, p = even[i % STEPS], q = even[(i + 1) % STEPS];
    return [mix(p[0], q[0], t), mix(p[1], q[1], t)];
  };
  // A boat loses way as it turns and takes longer to get it back. Two rounds settle the start.
  const step = length / STEPS, times = [0];
  let speed = SPEED;
  for (let k = 0; k < STEPS * 2; k++) {
    const a = at((k - 1) * step), b = at(k * step), d = at((k + 1) * step + 0.6), e = at(k * step - 0.6);
    const bend = abs(Math.atan2((b[0] - a[0]) * (d[1] - e[1]) - (b[1] - a[1]) * (d[0] - e[0]), (b[0] - a[0]) * (d[0] - e[0]) + (b[1] - a[1]) * (d[1] - e[1])));
    const curve = hypot(d[0] - e[0], d[1] - e[1]) / (step + 1.2);
    const goal = SPEED * (1 - 0.45 * min(1, max(bend * 1.5, (1 - curve) * 14)));
    speed += (goal - speed) * min(1, step * (goal < speed ? 1.6 : 0.3));
    if (k >= STEPS) times.push(times[times.length - 1] + step / speed);
  }
  const lap = times[STEPS];
  return {
    at, marks, lap,
    after(t) {
      const u = ((t % lap) + lap) % lap;
      let i = 0;
      for (let jump = 256; jump; jump >>= 1) if (i + jump <= STEPS - 1 && times[i + jump] <= u) i += jump;
      return (Math.floor(t / lap) * STEPS + i + (u - times[i]) / (times[i + 1] - times[i])) * step;
    },
  };
}

const TEAM: { stripe: V3; vest: V3; number: string }[] = [
  { stripe: [0.02, 0.09, 0.32], vest: [0.92, 0.1, 0.03], number: '2814' },
  { stripe: [0.62, 0.03, 0.03], vest: [0.95, 0.55, 0.02], number: '1093' },
  { stripe: [0.02, 0.3, 0.2], vest: [0.85, 0.75, 0.05], number: '3370' },
  { stripe: [0.8, 0.42, 0.02], vest: [0.05, 0.3, 0.7], number: '745' },
  { stripe: [0.03, 0.26, 0.42], vest: [0.85, 0.08, 0.16], number: '2256' },
];

/** Where a boat is and how it is sailing. */
function sail(c: Course, i: number, count: number, time: number) {
  // Everyone sails the same course, a little unevenly spaced, and gains or loses a few lengths.
  const s = c.after(((i + 0.13 * sin(i * 2.4)) / count + 0.18) * c.lap + time + 0.9 * sin(time * 0.05 + i * 2.1) + 0.5 * sin(time * 0.021 + i * 1.3));
  const ahead = c.at(s + 0.7), behind = c.at(s - 0.7), [x, z] = c.at(s);
  const l = hypot(ahead[0] - behind[0], ahead[1] - behind[1]);
  const fx = (ahead[0] - behind[0]) / l, fz = (ahead[1] - behind[1]) / l;
  // The wind over the boat: how much from ahead, how much from starboard.
  const front = -(WIND[0] * fx + WIND[1] * fz), right = -(WIND[0] * fz - WIND[1] * fx);
  const off = Math.acos(max(-1, min(1, front)));
  const side = -tanh(right / 0.16); // +1 with the boom out to starboard
  const gust = 0.5 + 0.5 * sin(time * 0.23 + i * 1.7) * sin(time * 0.11 + i);
  return {
    s, x, z, fx, fz,
    boom: side * max(0.16, min(1.3, (off - 0.42) * 0.62)),
    belly: side + 0.06 * sin(time * 9 + i) * (1 - abs(side)),
    heel: side * sin(off) * (0.13 + 0.13 * gust) + 0.025 * sin(time * 1.1 + i * 2.4),
    pitch: 0.022 * sin(time * 1.6 + i * 1.3) + 0.012,
    bob: 0.025 * sin(time * 1.35 + i * 1.9),
    kid: tanh(right / 0.3),
  };
}

interface Shape { aspect: number; wide: number }
const camera = ({ aspect, wide }: Shape) => {
  const focal = mix(0.94, 1.02, wide);
  const c = course(aspect / focal, wide, mix(21, 14.5, wide), mix(39, 34, wide));
  return { focal, c, count: wide > 0.5 ? 5 : 4 };
};

/**
 * The second of the race to open on, for any shape of window: a near boat side on, whole, and clear of
 * both buoys and the others. A still shows this one moment for good.
 */
export function openingMoment(shape: Shape) {
  const { focal, c, count } = camera(shape), edge = shape.aspect / 2 / focal;
  let best = 0, least = Infinity;
  for (let t = 0; t < 90; t += 0.5) {
    const boats = Array.from({ length: count }, (_, i) => sail(c, i, count, t));
    // Across the picture, -1 to 1, and half the width a boat takes there.
    const seen = boats.map((b, i) => ({ i, x: b.x / b.z / edge, half: (0.5 + 1.1 * max(abs(b.fx), abs(b.fz) * abs(b.boom))) / b.z / edge, z: b.z, fx: b.fx }));
    for (const hero of seen.filter((b) => abs(b.fx) > 0.8)) {
      // On a wide screen the time control takes the lower right.
      let cost = (shape.wide > 0.5 ? 4 * max(0, abs(hero.x) - 0.12) : abs(hero.x)) + hero.z / 12;
      // Clear of the buoys now above all, and still clear a few seconds later.
      for (const later of [0, 2.5, 5]) {
        const b = sail(c, hero.i, count, t + later);
        for (const [x, z] of c.marks) cost += (later ? 2 : 20) * max(0, 1.15 * hero.half + 0.75 / z / edge - abs(x / z / edge - b.x / b.z / edge));
      }
      for (const b of seen) cost += 8 * max(0, abs(b.x) + b.half - 0.98) + (b === hero ? 0 : 4 * max(0, hero.half + b.half - abs(b.x - hero.x)));
      // Nor should the rest pile up on each other or on the buoys.
      for (const b of seen) for (const [x, z] of c.marks) cost += 3 * max(0, b.half + 0.75 / z / edge - abs(x / z / edge - b.x));
      seen.forEach((a, i) => seen.slice(i + 1).forEach((b) => (cost += max(0, a.half + b.half - abs(a.x - b.x)))));
      if (cost < least) [best, least] = [t, cost];
    }
  }
  return best;
}

// Houses of the villages as scripts/sky/bake-coast.mjs prints them.
const WINDOWS = [[-0.1507, 0.0195], [-0.2038, 0.0241], [-0.1351, 0.0229], [-0.0501, 0.019], [-0.2038, 0.0108], [-0.0781, 0.023], [-0.1723, 0.0165], [-0.0972, 0.0211], [-0.2231, 0.025], [-0.1759, 0.0189], [-0.1111, 0.0222], [-0.6898, 0.0396], [-0.7627, 0.0421], [-0.7218, 0.0355], [-0.6668, 0.0416], [-0.6482, 0.038], [-0.7171, 0.0275], [-1.1226, 0.0337], [-1.0668, 0.0254], [-1.0822, 0.0327], [0.1942, 0.0408], [0.2282, 0.0442], [0.2425, 0.0559]];

// ---- Drawing -------------------------------------------------------------------------------

const pair = (p: number[]) => `vec2(${p.map((v) => v.toFixed(3)).join()})`;

const vertex = `#version 300 es
layout(location = 0) in vec3 pos;
layout(location = 1) in vec3 nor;
layout(location = 2) in vec4 col;
layout(location = 3) in vec2 at;
uniform vec4 place;   // x, z, forward x, forward z
uniform vec4 trim;    // boom, belly, heel, pitch
uniform vec3 crew;    // kid's side, bob, size
uniform vec3 stripe, vest;
uniform vec4 frame;   // aspect, horizon, bottom of the band, mirror
uniform float focal, eyes;
out vec3 world, normal, colour;
out vec2 uv;
flat out float kind;

vec2 turn(vec2 v, float a) { return vec2(v.x * cos(a) - v.y * sin(a), v.x * sin(a) + v.y * cos(a)); }
void main() {
  kind = floor(col.a + .5); uv = at;
  colour = kind == 1. ? stripe : kind == 5. ? vest : col.rgb;
  vec3 p = pos, n = nor;
  bool aboard = kind < 6. || kind > 8.5;
  if (aboard) {
    if (kind == 2. || kind == 3. || kind == 10.) {
      float a = trim.x * (1. + .13 * (p.y - .9));
      if (kind == 3.) a *= smoothstep(.0, .7, p.y);
      if (kind == 2.) { p.z *= trim.y; n = vec3(-n.xy * trim.y, 1.); }
      if (kind == 10.) p.z += uv.x * trim.y;
      vec3 aft = vec3(-cos(a), 0, sin(a)), side = vec3(sin(a), 0, cos(a));
      n = aft * n.x + side * n.z + vec3(0, n.y, 0);
      p = vec3(${MAST}, p.y, 0) + aft * p.x + side * p.z;
    }
    if (kind == 4. || kind == 5.) {
      // Changes sides on the floor, turning by way of the bow with their head down.
      float s = crew.x, mid = 1. - s * s, a = (1. - s) * 1.5708;
      p.z += p.y * (.2 * s * s - .34 * mid);
      p.y *= 1. - .1 * mid;
      p.xz = turn(p.xz, a); n.xz = turn(n.xz, a);
      p += vec3(-.32, -.02 + .12 * s * s * s * s, .27 * s);
    }
    p.yz = turn(p.yz, trim.z); n.yz = turn(n.yz, trim.z);
    p.xy = turn(p.xy, trim.w); n.xy = turn(n.xy, trim.w);
    p.y += crew.y;
  }
  if (kind == 8.) { p.xy = turn(p.xy, trim.z); p.yz = turn(p.yz, trim.w); p.y += crew.y; }
  if (aboard || kind == 8.) {
    vec2 f = place.zw;
    p = vec3(place.x + f.x * p.x + f.y * p.z, p.y, place.y + f.y * p.x - f.x * p.z);
    n = vec3(f.x * n.x + f.y * n.z, n.y, f.y * n.x - f.x * n.z);
  }
  world = p; normal = n;
  float y = p.y * frame.w;
  vec2 screen = vec2(focal * p.x * 2. / frame.x, ((frame.y - frame.z) * p.z + focal * (y - eyes)) / ${BAND.toFixed(2)} * 2. - p.z);
  gl_Position = vec4(screen, (p.z - 6.) * 400. / 394. * 2. - p.z, p.z);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 world, normal, colour;
in vec2 uv;
flat in float kind;
uniform sampler2D numbers;
uniform float row, power, time, dark, eyes;
uniform vec3 lamp, light, ambient, shade, haze, water, glow;
out vec4 color;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  if (kind == 7.) {
    float r = dot(uv, uv);
    if (r > 1.) discard;
    color = vec4(colour * (exp(-r * 22.) * .9 + .16 * (1. - r) * exp(-r * 4.)), 0);
    return;
  }
  if (kind == 6.) {
    // The wake. uv.x is metres of course, uv.y runs -1 to 1 across it, colour.x is age.
    float age = colour.x, edge = abs(uv.y);
    float n = noise(vec2(uv.x * 2.6, uv.y * 3.5)) * .6 + noise(vec2(uv.x * 7., uv.y * 9. + 3.)) * .4;
    float arms = smoothstep(.45, .8, edge) * smoothstep(1., .85, edge);
    float churn = smoothstep(.5 - age * .25, .1, edge);
    float a = (arms * .75 + churn * .9) * smoothstep(.3 + age * .25, .56 + age * .25, n + .1) * (1. - age) * (1. - age) * colour.y;
    vec3 c = light * power * .62 + ambient * .5;
    a = clamp(a, 0., .9);
    color = vec4(sqrt(min(c * .5, 1.) * a), a);
    return;
  }
  // The floor and the kid's seat are lower than the sea outside, which is what a boat is for. The
  // hull below the waterline is drawn clear but still counts as being in front of them.
  bool dry = kind == 4. || kind == 5. || kind == 9.;
  if (world.y < 0. && !dry) { color = vec4(0); return; }
  vec3 n = normalize(normal), eye = normalize(vec3(0, eyes, 0) - world), albedo = colour;
  float facing = dot(n, eye);
  if (facing < 0.) n = -n;
  float l = dot(n, lamp), sun = max(l, 0.) * .85 + max(l * .5 + .5, 0.) * .12;
  // Sky above, sea below.
  vec3 fill = mix(water * .9 + ambient * .3, mix(shade, ambient, .75), n.y * .5 + .5);
  // The sky behind us lights what faces us. White paint shows its colour too readily, so it is calmed.
  fill += ambient * .34 * max(-n.z, 0.);
  fill = mix(fill, vec3(dot(fill, vec3(.3, .6, .1))) * vec3(1.02, 1., .97), .45);
  vec3 c;
  if (kind == 2.) {
    // Dacron: seams, a window, the class mark and the number, readable from either side.
    float x = facing > 0. ? 1. - uv.x : uv.x;
    float seam = 1. - .1 * smoothstep(.06, .0, abs(fract(uv.y * 5. - uv.x * .55) - .5));
    seam *= 1. - .16 * smoothstep(.03, .015, min(uv.x, 1. - uv.x)) - .12 * smoothstep(.025, .012, min(uv.y, 1. - uv.y));
    float ink = texture(numbers, vec2(x, (row + 1. - uv.y) / 5.)).r;
    // The sprit's shadow, which shows through from the other side.
    vec2 at = mix(mix(${pair(TACK)}, ${pair(CLEW)}, uv.x), mix(${pair(THROAT)}, ${pair(PEAK)}, uv.x), uv.y), rod = normalize(${pair(PEAK)} - ${pair(HEEL)});
    at -= ${pair(HEEL)};
    seam *= 1. - .3 * smoothstep(.045, .012, abs(at.x * rod.y - at.y * rod.x));
    albedo *= seam * mix(vec3(1), vec3(.05, .09, .2), ink * .92);
    float through = max(-l, 0.) * .72 + .1 * max(1. - abs(l), 0.);
    // Seen against the sun the cloth glows, and more so in thin middle than at the doubled edges.
    float against = pow(max(dot(-eye, lamp), 0.), 6.);
    c = albedo * (light * power * (sun + through * (1. + .9 * against)) * 1.05 + fill * 1.05);
    c += albedo * vec3(1., .55, .22) * dark * .1 * exp(-uv.y * 2.2);
  } else {
    c = albedo * (light * power * sun * 1.05 + fill * (kind == 9. ? .55 : .95));
    // Wet gelcoat and vinyl shine a little.
    vec3 h = normalize(lamp + eye);
    if (kind < 2.) c += light * power * pow(max(dot(n, h), 0.), 60.) * .35;
    if (kind == 8.) {
      // Taut vinyl: welded seams, light soaking through the skin, the sky and sea mirrored at the
      // edges, one hard glint and a wide soft one.
      float ball = step(.2, colour.r);
      c *= 1. - ball * .22 * smoothstep(.012, .004, abs(fract(uv.x * 8.) - .5) / 8.);
      c += ball * albedo * light * power * .16 * (1. - max(l, 0.));
      vec3 r = reflect(-eye, n);
      vec3 around = mix(water * .8, mix(haze, ambient, smoothstep(.0, .6, r.y)), smoothstep(-.06, .06, r.y));
      c = mix(c, around, (.03 + .6 * pow(1. - max(dot(n, eye), 0.), 4.)) * (.4 + .6 * ball));
      float d = max(dot(n, h), 0.);
      c += light * power * (pow(d, 260.) * .9 + pow(d, 22.) * .13) * (.3 + .7 * ball);
    }
    c *= dry ? 1. : mix(.6, 1., smoothstep(0., .14, world.y));
  }
  c = mix(c, dot(c, vec3(.3, .6, .1)) * vec3(.78, .93, 1.2), .45 * dark * dark);
  c = mix(c, haze, clamp((world.z - 14.) * .0042, 0., .3));
  color = vec4(sqrt(clamp(c * .5, 0., 1.)), 1);
}`;

/** The mark and number of every sail, one row each, as they read from starboard. */
function numbers() {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: 512, height: 2560 });
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 2560);
  g.fillStyle = g.strokeStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  TEAM.forEach(({ number }, i) => {
    g.save();
    g.translate(256, i * 512);
    // A ring with a tiller through its foot.
    g.lineWidth = 15;
    g.beginPath(); g.ellipse(0, 88, 50, 34, 0, 0, 7); g.stroke();
    g.lineWidth = 17;
    g.beginPath(); g.moveTo(0, 88); g.lineTo(0, 146); g.stroke();
    g.font = '700 92px "Ysabeau Office Variable", "Arial Narrow", Arial, sans-serif';
    g.fillText('ESP', 0, 212);
    g.font = '700 124px "Ysabeau Office Variable", "Arial Narrow", Arial, sans-serif';
    g.fillText(number, 0, 306);
    g.restore();
  });
  return canvas;
}

export function createFleet(gl: WebGL2RenderingContext, build: (vertex: string, fragment: string) => WebGLProgram | null) {
  const program = build(vertex, fragment);
  if (!program) return null;
  const found = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name));
    return found.get(name)!;
  };
  const array = (data: Float32Array | null) => {
    const vao = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [3, 3, 4, 2].reduce((offset, size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
      return offset + size;
    }, 0);
    return { vao, buffer, count: data ? data.length / FLOATS : 0 };
  };
  const hull = array(boat()), mark = array(buoy()), loose = array(null);

  const sheet = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, sheet);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, numbers());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const picture = gl.createTexture(), drawn = gl.createFramebuffer(), solved = gl.createFramebuffer();
  const colour = gl.createRenderbuffer(), depth = gl.createRenderbuffer();
  let width = 0, height = 0, plan: ReturnType<typeof camera> | null = null, planned = 0;
  function resize(w: number, h: number) {
    if (w === width && h === height) return;
    [width, height] = [w, h];
    const samples = min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h * 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindRenderbuffer(gl.RENDERBUFFER, colour);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h * 2);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT16, w, h * 2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, solved);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
  }

  /** Draws into the texture bound to unit 1. */
  return function draw(view: View, w: number, screen: number) {
    const { aspect, time, look } = view;
    gl.activeTexture(gl.TEXTURE1);
    resize(w, Math.round(screen * BAND));
    if (aspect !== planned) { planned = aspect; plan = camera(view); }
    const { focal, c, count } = plan!;
    const fleet = Array.from({ length: count }, (_, i) => sail(c, i, count, time)).map((b, i) => ({ ...b, i })).sort((a, b) => b.z - a.z);

    // Wakes, then lanterns and windows, rebuilt every frame in one small buffer.
    const data: number[] = [];
    const add = (p: V3, c: V3, kind: number, u: number, v: number) => data.push(...p, 0, 1, 0, ...c, kind, u, v);
    const LONG = 30;
    for (const b of fleet) {
      const rib = Array.from({ length: LONG + 1 }, (_, k) => {
        const s = b.s + 0.95 - k * 0.42, p = c.at(s), q = c.at(s + 0.4), r = c.at(s - 0.4), l = hypot(q[0] - r[0], q[1] - r[1]);
        const half = 0.55 + k * 0.13;
        return { s, p, n: [((q[1] - r[1]) / l) * half, (-(q[0] - r[0]) / l) * half], age: k / LONG };
      });
      for (let k = 0; k < LONG; k++) for (const [j, side] of [[k, -1], [k + 1, -1], [k + 1, 1], [k, -1], [k + 1, 1], [k, 1]]) {
        const { s, p, n, age } = rib[j];
        add([p[0] + n[0] * side, 0, p[1] + n[1] * side], [age, 1, 0], KIND.foam, s, side);
      }
    }
    const wakes = data.length / FLOATS;
    const glow = (x: number, y: number, z: number, r: number, k: number) => {
      const colour: V3 = [k, k * 0.62, k * 0.27];
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) add([x + u * r, y + v * r, z], colour, KIND.lamp, u, v);
    };
    if (view.dark > 0.02) {
      const z = 300, [cx, across, up] = view.coast;
      WINDOWS.forEach(([x, h], i) => glow(((cx - aspect / 2 + x * across) * z) / focal, view.eye + ((h * up) * z) / focal, z, (0.011 * z) / focal, view.dark * (0.55 + 0.45 * ((i * 0.618) % 1))));
      for (const b of fleet) glow(b.x + b.fx * MAST + b.heel * b.fz * 2.7, 2.72 + b.bob, b.z + b.fz * MAST - b.heel * b.fx * 2.7 - 0.1, 0.5, view.dark);
    }
    const lamps = data.length / FLOATS - wakes;

    gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
    gl.viewport(0, 0, width, height * 2);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, sheet);
    gl.uniform1i(at('numbers'), 1);
    gl.uniform1f(at('focal'), focal);
    gl.uniform1f(at('eyes'), view.eye);
    const [low, deep] = reach(view.eye);
    gl.uniform1f(at('power'), look.power);
    gl.uniform1f(at('time'), time);
    gl.uniform1f(at('dark'), view.dark);
    gl.uniform3fv(at('lamp'), view.lamp);
    for (const k of ['light', 'ambient', 'shade', 'haze', 'water', 'glow'] as const) gl.uniform3fv(at(k), look[k]);
    gl.bindVertexArray(loose.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, loose.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const mirror of [1, -1]) {
      gl.viewport(0, mirror > 0 ? height : 0, width, height);
      gl.uniform4f(at('frame'), aspect, view.hy, view.hy - (mirror > 0 ? low : deep), mirror);
      if (mirror > 0) {
        gl.bindVertexArray(loose.vao);
        gl.drawArrays(gl.TRIANGLES, 0, wakes);
      }
      gl.enable(gl.DEPTH_TEST);
      gl.bindVertexArray(hull.vao);
      for (const b of fleet) {
        const team = TEAM[b.i];
        gl.uniform4f(at('place'), b.x, b.z, b.fx, b.fz);
        gl.uniform4f(at('trim'), b.boom, b.belly, b.heel, b.pitch);
        gl.uniform3f(at('crew'), b.kid, b.bob, 1);
        gl.uniform3fv(at('stripe'), team.stripe);
        gl.uniform3fv(at('vest'), team.vest);
        gl.uniform1f(at('row'), b.i);
        gl.drawArrays(gl.TRIANGLES, 0, hull.count);
      }
      gl.bindVertexArray(mark.vao);
      c.marks.forEach(([x, z], i) => {
        gl.uniform4f(at('place'), x, z, 1, 0);
        gl.uniform4f(at('trim'), 0, 0, 0.09 * sin(time * 1.2 + i * 2) + 0.05, 0.05 * sin(time * 0.9 + i));
        gl.uniform3f(at('crew'), 0, 0.05 * sin(time * 1.3 + i), 1);
        gl.drawArrays(gl.TRIANGLES, 0, mark.count);
      });
      if (lamps) {
        gl.bindVertexArray(loose.vao);
        gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES, wakes, lamps);
        gl.depthMask(true);
      }
      gl.disable(gl.DEPTH_TEST);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawn);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, solved);
    gl.blitFramebuffer(0, 0, width, height * 2, 0, 0, width, height * 2, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, picture);
  };
}
