// Bakes the coast of Asturias, seen from the sea looking south, into static/sky/coast.webp.
//
// Three real terrains stand one behind the other: the cliffs and coves, the green sierra, and the
// limestone of the Picos de Europa, which is carved by running water over it. Each is drawn from sea
// level and lit once from the left, the right and above. The page's shader mixes those lightings by
// where the sun is, the same way it does for the clouds.
//
// Usage: node scripts/sky/bake-coast.mjs [outfile] [--preview file.png] [--draft] [--only=picos|sierra|coast]
// --draft bakes at a quarter of the detail, for looking at with --preview.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

// src/scripts/sky/shader.ts reads the same numbers. One view unit is the height of the screen.
const DRAFT = isMainThread ? process.argv.includes('--draft') : workerData.draft;
const W = DRAFT ? 2048 : 4096, H = W / 8; // one tile
const LEFT = -1.75, WIDTH = 2.9; // view units, 0 is the middle of the Picos
const PASSES = ['alpha', 'left', 'right', 'top', 'sky', 'depth', 'green', 'tone'];
const SS = DRAFT ? 1 : 2;
const Z0 = 2.77; // a long lens

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rng = (a) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const RAND = Float32Array.from({ length: 65536 }, rng(5));
const cell = (x, y, z) => RAND[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & 65535];
/** Value noise, -1 to 1. */
function noise(x, y, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); w = w * w * (3 - 2 * w);
  const plane = (k) => mix(mix(cell(i, j, k), cell(i + 1, j, k), u), mix(cell(i, j + 1, k), cell(i + 1, j + 1, k), u), v);
  return (w ? mix(plane(k), plane(k + 1), w) : plane(k)) * 2 - 1;
}
function fbm(x, y, octaves, z = 0) {
  let sum = 0, a = 0.5;
  for (let o = 0; o < octaves; o++) { sum += a * noise(x, y, z + o * 17); [x, y] = [x * 1.62 + y * 1.21, y * 1.62 - x * 1.21]; a *= 0.5; }
  return sum;
}
function ridged(x, y, octaves, z = 0) {
  let sum = 0, a = 0.5, w = 1;
  for (let o = 0; o < octaves; o++) {
    const n = (1 - Math.abs(noise(x, y, z + o * 17))) ** 2 * w;
    sum += a * n; w = clamp(n * 1.7); a *= 0.52;
    [x, y] = [x * 1.62 + y * 1.21, y * 1.62 - x * 1.21];
  }
  return sum;
}
/** Smooth curve through [x, y] pairs. */
const curve = (points) => (x) => {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) if (x < points[i][0]) return mix(points[i - 1][1], points[i][1], smooth(points[i - 1][0], points[i][0], x));
  return points.at(-1)[1];
};
/** Round tree crowns: 0 on the ground to 1 at the top of a crown. */
function crowns(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  let best = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const px = i + a + cell(i + a, j + b, 3), py = j + b + cell(i + a, j + b, 4), r = 0.55 + 0.4 * cell(i + a, j + b, 5);
    const d = 1 - ((x - px) ** 2 + (y - py) ** 2) / (r * r);
    if (d > 0) best = Math.max(best, Math.sqrt(d) * r);
  }
  return best;
}
/** Hedged fields: distance to the nearest edge and an id per field. */
function fields(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  let a = 9, b = 9, id = 0;
  for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
    const d = Math.hypot(i + u + cell(i + u, j + v, 7) - x, j + v + cell(i + u, j + v, 8) - y);
    if (d < a) { b = a; a = d; id = cell(i + u, j + v, 9); } else if (d < b) b = d;
  }
  return { edge: b - a, id };
}

class Terrain {
  constructor(step, x0, x1, deep) {
    Object.assign(this, { step, x0, nx: Math.ceil((x1 - x0) / step), nz: Math.ceil(deep / step), deep });
    this.h = new Float32Array(this.nx * this.nz);
  }
  fill(fn) {
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.h[j * this.nx + i] = fn(this.x0 + i * this.step, j * this.step, this.h[j * this.nx + i]);
  }
  at(x, z) {
    const u = clamp((x - this.x0) / this.step, 0, this.nx - 1.001), v = clamp(z / this.step, 0, this.nz - 1.001);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * this.nx + i, h = this.h;
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + this.nx] * (1 - a) + h[k + this.nx + 1] * a) * b;
  }
  /** Rain: each drop runs downhill, picks up rock where it is fast and drops it where it slows. */
  erode(drops, seed, strength = 0.3) {
    const R = rng(seed), { nx, nz, h } = this, scale = 1 / this.step;
    for (let k = 0; k < nx * nz; k++) h[k] *= scale;
    for (let n = 0; n < drops; n++) {
      let x = R() * (nx - 3) + 1, y = R() * (nz - 3) + 1, dx = 0, dy = 0, speed = 1, water = 1, load = 0;
      for (let s = 0; s < 70; s++) {
        const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * nx + i;
        const a = h[k], b = h[k + 1], c = h[k + nx], d = h[k + nx + 1];
        const gx = (b - a) * (1 - v) + (d - c) * v, gy = (c - a) * (1 - u) + (d - b) * u;
        const here = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
        dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92;
        const len = Math.hypot(dx, dy); if (len < 1e-6) break;
        dx /= len; dy /= len; x += dx; y += dy;
        if (x < 1 || y < 1 || x >= nx - 2 || y >= nz - 2) break;
        const i2 = x | 0, j2 = y | 0, u2 = x - i2, v2 = y - j2, k2 = j2 * nx + i2;
        const fall = (h[k2] * (1 - u2) + h[k2 + 1] * u2) * (1 - v2) + (h[k2 + nx] * (1 - u2) + h[k2 + nx + 1] * u2) * v2 - here;
        const room = Math.max(-fall, 0.01) * speed * water * 3;
        let put;
        if (load > room || fall > 0) put = fall > 0 ? Math.min(fall, load) : (load - room) * 0.3;
        else put = -Math.min((room - load) * strength, -fall);
        load -= put;
        h[k] += put * (1 - u) * (1 - v); h[k + 1] += put * u * (1 - v); h[k + nx] += put * (1 - u) * v; h[k + nx + 1] += put * u * v;
        speed = Math.sqrt(Math.max(0, speed * speed - fall * 1.2)); water *= 0.985;
      }
    }
    for (let k = 0; k < nx * nz; k++) h[k] /= scale;
  }
}

// ---- The three terrains -------------------------------------------------------------------------
// x and heights in view units, z away from the viewer. Each returns the ground and what covers it.

const LAYERS = {
  picos() {
    const t = new Terrain(1 / 640, -2.6, 1.3, 1.5);
    const crest = curve([[-2.4, 0.1], [-1.5, 0.12], [-1.0, 0.15], [-0.62, 0.19], [-0.32, 0.262], [-0.15, 0.215], [0.0, 0.18], [0.13, 0.225], [0.24, 0.2], [0.38, 0.115], [0.55, 0.04], [0.75, 0], [1.3, -0.02]]);
    t.fill((x, z) => {
      const wx = x + 0.09 * fbm(x * 3, z * 3, 4, 50), wz = z + 0.09 * fbm(x * 3, z * 3, 4, 90);
      const wall = 0.25 * smooth(0, 0.5, z) + 0.75 * smooth(0.25, 0.95, z);
      return crest(x) * wall * (0.5 + 0.62 * ridged(wx * 4.4, wz * 3.4, 7, 3) + 0.3 * fbm(wx * 9, wz * 9, 5, 44)) * 1.12;
    });
    t.erode(150000, 3, 0.12);
    // Limestone breaks into tilted beds and blocks, not into the even flutes that running water leaves.
    t.fill((x, z, h) => {
      const w = smooth(0.05, 0.14, h), q = fbm(x * 14, z * 14, 3, 70);
      const bed = (h + x * 0.2 + 0.03 * q) * 62, step = bed - Math.floor(bed);
      return h + w * (0.0075 * (smooth(0.25, 0.75, step) - step) + 0.017 * fbm(x * 26 + q, z * 26, 5, 81) + 0.012 * (ridged(x * 17 + z * 9, z * 12, 4, 23) - 0.5));
    });
    return {
      t, depth: (z) => 0.78 + 0.12 * z,
      cover(x, z, h, slope) {
        const patch = fbm(x * 22, z * 22, 4, 33), fine = noise(x * 170, z * 170, 6);
        const snow = smooth(0.12, 0.2, h + patch * 0.08) * smooth(1.6, 0.85, slope + patch * 0.5 + fine * 0.12);
        const green = smooth(0.135, 0.07, h + patch * 0.08) * smooth(1.7, 0.8, slope);
        const strata = 0.5 + 0.5 * noise((h + x * 0.2 + 0.03 * patch) * 170, 3, 1);
        return [green * (1 - snow), mix(mix(0.36 + 0.24 * strata + 0.24 * patch, 0.45 + 0.2 * patch, green), 1, snow)];
      },
      bump: 0.45, freq: 260,
    };
  },
  sierra() {
    const t = new Terrain(1 / 900, -2.3, 1.7, 0.8);
    const crest = curve([[-2.2, 0.11], [-1.6, 0.15], [-1.15, 0.115], [-0.75, 0.15], [-0.4, 0.105], [-0.05, 0.1], [0.16, 0.115], [0.34, 0.085], [0.5, 0.045], [0.62, 0.018], [0.72, -0.01], [1.7, -0.01]]);
    t.fill((x, z) => {
      const wall = smooth(0, 0.42, z) * smooth(0.8, 0.55, z);
      const n = 0.62 + 0.75 * fbm(x * 5, z * 5, 6, 12) + 0.35 * ridged(x * 4 + 3, z * 4, 5, 60);
      return crest(x) * (0.1 + 0.9 * wall) * n * 1.25 - 0.004;
    });
    t.erode(260000, 8, 0.2);
    const wood = (x, z, h) => smooth(-0.12, 0.12, fbm(x * 9, z * 9, 4, 71) + smooth(0.02, 0.09, h) * 0.3 - 0.08);
    const ground = t.h.slice();
    t.fill((x, z, h) => (h > 0.002 ? h + wood(x, z, h) * crowns(x * 150, z * 150) * 0.0042 : h));
    const bare = Object.assign(Object.create(Terrain.prototype), t, { h: ground });
    return {
      t, depth: (z) => 0.38 + 0.22 * z,
      cover(x, z, h) {
        const e = 0.004, s = Math.hypot(bare.at(x + e, z) - bare.at(x - e, z), bare.at(x, z + e) - bare.at(x, z - e)) / (2 * e);
        const patch = fbm(x * 30, z * 30, 4, 21), w = wood(x, z, bare.at(x, z));
        const rock = smooth(0.075, 0.115, h + patch * 0.03) * smooth(0.55, 0.95, s + patch * 0.5);
        const f = fields(x * 26, z * 20);
        const meadow = 0.62 + 0.3 * f.id - 0.25 * smooth(0.1, 0.02, f.edge);
        return [1 - rock, mix(mix(meadow, 0.2 + 0.12 * patch, w), 0.6 + 0.3 * patch, rock)];
      },
      bump: 0.12, freq: 500,
    };
  },
  coast() {
    const t = new Terrain(1 / 1500, -2.1, 1.45, 0.52);
    // How far back the sea reaches, and how high the cliff stands over it.
    const shore = curve([[-2, 0.05], [-1.35, 0.02], [-0.95, 0.07], [-0.62, 0.03], [-0.4, 0.045], [-0.29, 0.15], [-0.1, 0.19], [0.03, 0.13], [0.13, 0.04], [0.33, 0.015], [0.45, 0.03], [0.485, 0.5], [2, 0.5]]);
    const cliff = curve([[-2, 0.034], [-1.5, 0.05], [-1.2, 0.016], [-1.1, 0.014], [-0.95, 0.032], [-0.72, 0.022], [-0.55, 0.05], [-0.43, 0.056], [-0.33, 0.03], [-0.26, 0.01], [-0.02, 0.01], [0.05, 0.03], [0.14, 0.05], [0.24, 0.034], [0.32, 0.04], [0.42, 0.024], [0.485, 0.012]]);
    const inland = curve([[-2, 0.2], [-1.2, 0.17], [-0.8, 0.2], [-0.4, 0.17], [-0.15, 0.13], [0.1, 0.17], [0.3, 0.12], [0.43, 0.02], [0.5, 0]]);
    // Sea stacks: x, z, radius, height.
    const stacks = [[-0.05, -0.01, 0.017, 0.042], [-0.088, 0.0, 0.008, 0.017], [0.522, 0.04, 0.016, 0.036], [0.556, 0.05, 0.009, 0.019], [0.58, 0.05, 0.005, 0.007], [-0.285, -0.02, 0.015, 0.03], [-0.255, 0.0, 0.006, 0.01], [-1.13, 0.0, 0.017, 0.034], [-1.17, 0.02, 0.008, 0.014]];
    const wood = (x, z) => smooth(0.02, 0.2, fbm(x * 11, z * 11, 4, 40) + 0.04);
    // The rock lies in thick beds that dip to the west, and the sea has opened gullies along the joints.
    const DIP = 0.34, BED = 105;
    const beds = (x, z, h) => (h + x * DIP + 0.006 * fbm(x * 16, z * 16, 3, 70)) * BED;
    const gully = (x) => {
      let open = 0;
      for (let i = Math.floor(x * 13) - 1; i <= x * 13 + 1; i++) {
        const at = (i + 0.2 + 0.6 * cell(i, 5, 2)) / 13, wide = 0.007 + 0.012 * cell(i, 6, 2) ** 2;
        open = Math.max(open, smooth(wide, 0, Math.abs(x - at)) * cell(i, 7, 2) ** 1.5);
      }
      return open;
    };
    const parts = (x, z) => {
      const wx = x + 0.02 * fbm(x * 26, z * 26, 4, 14);
      // Broad buttresses with bays between them, broken by the gullies.
      const back = z - 0.05 - shore(wx) - 0.05 * fbm(x * 15, z * 7, 4, 6) - 0.03 * ridged(x * 15 + 2, z * 9, 3, 26) - 0.013 * gully(wx + z * 0.25) + 0.016;
      let h = -0.006, rock = 1;
      if (back > -0.03) {
        const top = cliff(x) * (1 + 0.75 * fbm(x * 13, z * 5, 4, 2));
        const f = clamp(back / 0.034);
        let face = f ** 0.7;
        // Hard beds stand out as steps and the soft ones between them weather back into ledges.
        const b = beds(x, z, top * face), k = b - Math.floor(b), hard = cell(Math.floor(b), 3, 3);
        face = clamp(face + ((smooth(0.3, 0.72, k) - k) * (0.5 + 0.8 * hard) / BED) / Math.max(top, 0.02) * smooth(0, 0.15, f) * smooth(1, 0.8, f));
        const roll = Math.max(0, back - 0.02);
        h = top * face * smooth(-0.002, 0.004, back) + inland(x) * roll * (1 + 0.7 * fbm(x * 6, z * 6, 4, 19)) - 0.004 * (back < 0 ? 1 : 0);
        rock = 1 - smooth(0.82, 1.0, f + 0.25 * noise(x * 60, z * 60, 31));
        if (top < 0.018) rock = Math.max(rock * 0.4, smooth(0.045, 0.03, back));
      }
      return { h, rock, back };
    };
    const stackAt = (x, z) => {
      let h = -1;
      for (const [sx, sz, r, tall] of stacks) {
        const d = Math.hypot(x - sx, (z - sz - 0.06) * 0.9) + r * 0.45 * fbm(x * 60, z * 60, 4, sx * 90);
        if (d < r * 1.35) h = Math.max(h, tall * (smooth(r * 1.3, r * 0.55, d) * 0.86 + 0.18 * noise(x * 90, z * 90, 77) * smooth(r, 0, d)) - 0.002);
      }
      return h;
    };
    // Villages: white houses with tiled roofs, looking out to sea.
    const houses = [];
    const R = rng(77);
    for (const [vx, n, spread, near] of [[-0.15, 17, 0.1, 0.028], [-0.74, 9, 0.08, 0.05], [-1.16, 6, 0.05, 0.05], [0.24, 4, 0.04, 0.07]]) {
      for (let i = 0; i < n; i++) {
        const x = vx + (R() - 0.5) * 2 * spread;
        houses.push({ x, z: 0.05 + shore(x) + near + R() * 0.09, w: 0.0044 + R() * 0.003, d: 0.0045, tall: 0.0058 + R() * 0.003 });
      }
    }
    for (const o of houses) o.floor = parts(o.x, o.z).h;
    const house = (x, z) => houses.find((o) => Math.abs(x - o.x) < o.w && Math.abs(z - o.z) < o.d);
    t.fill((x, z) => {
      const { h, rock, back } = parts(x, z), o = house(x, z);
      if (o) return o.floor + o.tall + 0.0034 * (1 - Math.abs(z - o.z) / o.d);
      const hedge = smooth(0.07, 0.02, fields(x * 17, z * 13).edge) * 0.8;
      const lone = Math.max(wood(x, z), hedge * smooth(-0.3, 0.2, noise(x * 40, z * 40, 9)));
      const tree = rock < 0.3 && back > 0.045 ? lone * crowns(x * 105, z * 105) * 0.0095 : 0;
      const near = houses.some((q) => Math.abs(x - q.x) < q.w * 1.8 && z < q.z && z > q.z - 0.03);
      return Math.max(h + (near ? 0 : tree), stackAt(x, z));
    });
    const list = houses.map((o) => {
      const s = Z0 / (Z0 + o.z);
      return [o.x * s, (o.floor + o.tall * 0.55) * s].map((v) => +v.toFixed(4));
    });
    return {
      t, houses: list, depth: (z) => 0.05 + 0.3 * z,
      cover(x, z, h, slope) {
        const { h: g, rock, back } = parts(x, z), s = stackAt(x, z), o = house(x, z);
        const patch = fbm(x * 50, z * 50, 4, 21) ;
        const b = beds(x, z, h), k = b - Math.floor(b);
        // Each bed has its own grey, with a dark seam under it.
        const strata = clamp(0.25 + 0.6 * cell(Math.floor(b), 3, 3) + 0.22 * noise(b * 4, x * 14, 1)) * (1 - 0.5 * smooth(0.16, 0.02, k));
        const wet = smooth(0.001, 0.007, h + 0.002 * patch);
        const stone = Math.max(0.13, (0.2 + 0.4 * strata + 0.42 * patch) * mix(0.4, 1, wet));
        if (o && h > o.floor + 0.0004) return h > o.floor + o.tall - 0.0003 ? [0, 0.02] : [0, 1];
        if (s > g) return [smooth(0.026, 0.033, h) * smooth(2.2, 1.1, slope) * 0.9, stone];
        if (cliff(x) < 0.02 && back < 0.028) return [0, mix(0.45, 0.76, smooth(0.0005, 0.003, h))]; // sand
        const f = fields(x * 17, z * 13);
        const tree = h - g > 0.0012 ? 1 : 0;
        const meadow = 0.66 + 0.34 * f.id + 0.2 * patch;
        const scrub = smooth(-0.05, 0.3, patch + 0.3 * noise(x * 90, (h + x * DIP) * 220, 6)) * smooth(0.008, 0.024, h) * 0.85;
        const green = Math.max(1 - rock, scrub);
        return [green, mix(stone, mix(meadow, 0.17 + 0.1 * patch, tree), green)];
      },
      bump: 0.75, freq: 420,
    };
  },
};

// ---- Drawing ------------------------------------------------------------------------------------

const unit = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
// The sun is really behind this coast all day. A little of it is brought round to the front so the
// land has form, which is what a painter would do.
const LIGHTS = [unit([-0.8, 0.42, -0.42]), unit([0.8, 0.42, -0.42]), unit([-0.12, 0.86, -0.5])];

function draw(name) {
  const { t, cover, depth, bump, freq, houses } = LAYERS[name]();
  const w = W * SS, h = H * SS, density = w / WIDTH;
  const sum = PASSES.map(() => new Float32Array(W * H));
  const shadow = (x, y, z, [lx, ly, lz]) => {
    let open = 1, d = t.step * 1.6;
    const flat = Math.hypot(lx, lz);
    for (let i = 0; i < 34; i++) {
      const over = y + (d * ly) / flat - t.at(x + (d * lx) / flat, z + (d * lz) / flat);
      open = Math.min(open, 0.5 + (over / d) * 9);
      if (open <= 0) return 0;
      d *= 1.16;
    }
    return clamp(open);
  };
  for (let sx = 0; sx < w; sx++) {
    const vx = LEFT + (sx + 0.5) / density;
    let filled = 0, ph = -1, pz = 0;
    for (let z = 0; z < t.deep; z += t.step * 0.8) {
      const s = Z0 / (Z0 + z), gh = t.at(vx / s, z), row = Math.min(h, gh * s * density);
      while (filled + 0.5 < row) {
        const y = (filled + 0.5) / density;
        const k = ph < -0.5 ? 1 : clamp((y - ph * s) / Math.max(1e-6, (gh - ph) * s));
        const zz = mix(pz, z, k), hh = y / s, xx = (vx * (Z0 + zz)) / Z0;
        const e = t.step * 0.9;
        const gx = (t.at(xx + e, zz) - t.at(xx - e, zz)) / (2 * e), gz = (t.at(xx, zz + e) - t.at(xx, zz - e)) / (2 * e);
        const slope = Math.hypot(gx, gz);
        const [green, tone] = cover(xx, zz, hh, slope);
        // Rough rock, too fine for the ground itself.
        const rough = bump * (1 - green * 0.8), n0 = noise(xx * freq, hh * freq, zz * freq);
        const nx = -gx + rough * (n0 + noise(xx * freq * 0.4, hh * freq * 0.4, 7)), ny = 1 + rough * noise(xx * freq * 0.7, hh * freq * 1.6, 5), nz = -gz - 0.0001;
        const l = Math.hypot(nx, ny, nz);
        const lit = LIGHTS.map((L) => {
          const a = (nx * L[0] + ny * L[1] + nz * L[2]) / l;
          return a > 0 ? a * shadow(xx, hh, zz, L) : 0;
        });
        let sky = 0;
        for (let a = 0; a < 6; a++) {
          const ang = a * 1.0472 + 0.3, ax = Math.cos(ang), az = Math.sin(ang);
          let top = 0;
          for (let d = t.step * 2; d < 0.09; d *= 2.1) top = Math.max(top, (t.at(xx + ax * d, zz + az * d) - hh) / d);
          sky += 1 - top / Math.sqrt(1 + top * top);
        }
        const values = [1, ...lit, sky / 6, depth(zz), green, clamp(tone)];
        const at = (H - 1 - ((filled / SS) | 0)) * W + ((sx / SS) | 0);
        for (let p = 0; p < values.length; p++) sum[p][at] += values[p];
        filled++;
      }
      ph = gh; pz = z;
      if (filled >= h) break;
    }
  }
  for (const s of sum) for (let i = 0; i < s.length; i++) s[i] /= SS * SS;
  return { sum, houses };
}

if (!isMainThread) {
  const { sum, houses } = draw(workerData.name);
  parentPort.postMessage({ sum, houses }, sum.map((s) => s.buffer));
} else {
  const { default: sharp } = await import('sharp');
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
  const args = process.argv.slice(2).filter((a) => a !== '--draft' && !a.startsWith('--only=')), flag = args.indexOf('--preview');
  const preview = flag < 0 ? null : args.splice(flag, 2)[1];
  const layers = await Promise.all(['picos', 'sierra', 'coast'].filter((name) => !only || name === only).map((name) => new Promise((ok, bad) => {
    new Worker(new URL(import.meta.url), { workerData: { name, draft: DRAFT } }).once('message', ok).once('error', bad);
  })));
  console.log('houses', JSON.stringify(layers.at(-1).houses));
  const out = PASSES.map(() => new Float32Array(W * H));
  for (const { sum } of layers) for (let i = 0; i < W * H; i++) for (let p = 0; p < PASSES.length; p++) out[p][i] = sum[p][i] + out[p][i] * (1 - sum[0][i]);
  // Stored without the edge blended in, and as square roots, which keeps the shadows smooth.
  const tiles = out.map((data, p) => Buffer.from(Uint8Array.from(data, (v, i) => 255 * (p ? Math.sqrt(clamp(v / Math.max(out[0][i], 1e-3))) : clamp(v)))));
  // Bleed colour up past the skyline so filtering has something to read.
  for (const t of tiles.slice(1)) for (let x = 0; x < W; x++) for (let y = H - 2, last = 0; y >= 0; y--) { const i = y * W + x; if (out[0][i] > 0.02) last = t[i]; else t[i] = last; }
  const outfile = args[0] ?? 'static/sky/coast.webp';
  const info = await sharp(Buffer.concat(tiles), { raw: { width: W, height: H * PASSES.length, channels: 1 } }).webp({ quality: 62, effort: 5 }).toFile(outfile);
  console.log(outfile, `${(info.size / 1024).toFixed(0)} KB`);
  if (preview) {
    const rgb = Buffer.alloc(W * H * 3);
    for (let i = 0; i < W * H; i++) {
      const v = tiles.map((t) => (t[i] / 255) ** 2), a = tiles[0][i] / 255;
      const lit = v[3] * 0.5 + v[1] * 0.75, sky = v[4] * 0.4;
      for (let c = 0; c < 3; c++) {
        const rock = mix([0.16, 0.12, 0.1][c], [0.8, 0.77, 0.72][c], v[7]), grass = mix([0.02, 0.05, 0.015][c], [0.23, 0.4, 0.07][c], v[7]);
        const col = mix(mix(rock, grass, v[6]) * (lit * [1.3, 1.2, 1][c] + sky * [0.6, 0.8, 1.1][c]), [0.45, 0.62, 0.8][c], v[5] * 0.55);
        rgb[i * 3 + c] = 255 * clamp(mix([0.3, 0.5, 0.8][c], col, a)) ** (1 / 2.2);
      }
    }
    await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).png().toFile(preview);
  }
}
