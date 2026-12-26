// Bakes the cumulus into static/sky/clouds.webp and the sea of clouds into deck.webp.
//
// Each cloud is a real volume: a tower of spheres that grow smaller spheres on their surface
// (that is roughly how cumulus grows), roughened with noise. The volume is lit once from each of
// several fixed directions and flattened. The page's shader then mixes those lightings by where
// the sun is, so the clouds get proper shading at every hour for the price of a few texture reads.
//
// Usage: [ONLY=deck] node scripts/sky/bake-clouds.mjs [outdir] [--preview dir]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const W = 2048; // every layer wraps horizontally at this width
const ZP = 2; // one voxel is 1px wide, 1px high and 2px deep

// Atlas order matters: src/scripts/sky/shader.ts reads the same tiles.
const LAYERS = {
  towers: { H: 640, D: 210, seed: 11, soft: 3.2 },
  far: { H: 200, D: 70, seed: 27, soft: 1.8 },
  near: { H: 240, D: 110, seed: 42, soft: 7 },
  // The top of a whole layer of cloud, closed at the bottom. It has a picture of its own, deck.webp.
  deck: { H: 420, D: 180, seed: 73, soft: 3.4 },
};
const FILES = { 'clouds.webp': ['towers', 'far', 'near'], 'deck.webp': ['deck'] };
const PASSES = ['alpha', 'left', 'right', 'top', 'back', 'sky'];

const rng = (a) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// ---- Shapes -------------------------------------------------------------------------------

/** One convective tower: a stack of spheres, each budding smaller ones on its upper side. */
function tower(out, R, { x, z, base, width, height, lean = 0, minR = 4 }) {
  const n = Math.max(3, Math.round((height / width) * 5));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    // Broad foot, a waist, then a swollen head.
    const profile = 0.5 - 0.2 * smooth(0, 0.5, t) + 0.13 * smooth(0.5, 0.82, t);
    const r = width * profile * (0.8 + R() * 0.4);
    const spread = width * (0.34 - 0.16 * t);
    const s = {
      x: x + lean * t * height + (R() - 0.5) * 2 * spread,
      y: base + r * 0.35 + t * (height - r * 1.2),
      z: z + (R() - 0.5) * spread,
      r,
    };
    bud(out, R, s, minR, 0);
  }
}

function bud(out, R, s, minR, depth) {
  out.push(s);
  if (depth > 3) return;
  const n = [13, 11, 9, 6][depth];
  for (let i = 0; i < n; i++) {
    const r = s.r * (0.28 + R() * R() * 0.36);
    if (r < minR) continue;
    // Bias buds up and toward the viewer, where they are seen.
    const a = R() * Math.PI * 2;
    const y = -0.25 + R() * 1.25;
    const q = Math.sqrt(Math.max(0, 1 - y * y));
    const d = s.r * (0.82 + R() * 0.16);
    bud(out, R, { x: s.x + Math.cos(a) * q * d, y: s.y + y * d, z: s.z + Math.sin(a) * q * d, r }, minR, depth + 1);
  }
}

function shapes(name) {
  const { H, D, seed } = LAYERS[name];
  const R = rng(seed);
  const out = [];
  const Z = D * ZP;
  if (name === 'towers') {
    const base = 26;
    // The big one, with shoulders. The composition in the hero is built around x = 1300.
    tower(out, R, { x: 1300, z: Z * 0.44, base, width: 275, height: 525, lean: 0.03 });
    tower(out, R, { x: 1150, z: Z * 0.56, base, width: 215, height: 330, lean: -0.05 });
    tower(out, R, { x: 1445, z: Z * 0.55, base, width: 250, height: 430, lean: 0.05 });
    tower(out, R, { x: 1590, z: Z * 0.6, base, width: 200, height: 225, lean: 0.12 });
    tower(out, R, { x: 1020, z: Z * 0.62, base, width: 165, height: 165 });
    tower(out, R, { x: 1680, z: Z * 0.6, base, width: 130, height: 150 });
    // Company for it, lower and further along.
    tower(out, R, { x: 650, z: Z * 0.5, base, width: 125, height: 140, lean: 0.05 });
    tower(out, R, { x: 560, z: Z * 0.5, base, width: 105, height: 95 });
    tower(out, R, { x: 755, z: Z * 0.5, base, width: 105, height: 80 });
    tower(out, R, { x: 225, z: Z * 0.5, base, width: 180, height: 290, lean: 0.04 });
    tower(out, R, { x: 90, z: Z * 0.5, base, width: 150, height: 190 });
    tower(out, R, { x: 1930, z: Z * 0.5, base, width: 120, height: 130 });
  } else if (name === 'far') {
    for (let x = 0; x < W; ) {
      const g = 0.35 + 0.65 * Math.abs(Math.sin(x * 0.0046 + 1.3) * Math.sin(x * 0.0113 + 0.4));
      const height = (34 + R() * 95) * g + 14;
      const width = 40 + R() * 46;
      tower(out, R, { x, z: Z * (0.35 + R() * 0.3), base: 12, width, height, lean: (R() - 0.3) * 0.2, minR: 2.2 });
      x += width * (0.35 + R() * 0.75) + (R() < 0.12 ? 90 : 0);
    }
  } else if (name === 'deck') {
    // Three ranks, tall at the back and low in front, in swells that rise and fall along the way.
    for (const [z, low, tall, wide, phase] of [[0.26, 140, 190, 130, 0.6], [0.5, 95, 150, 105, 2.3], [0.78, 35, 95, 84, 4.4]]) {
      for (let x = 0; x < W; ) {
        const t = (x / W) * Math.PI * 2;
        const swell = clamp(0.5 + 0.34 * Math.sin(t * 2 + phase) + 0.26 * Math.sin(t * 5 + phase * 2.7) + 0.14 * Math.sin(t * 9 + phase));
        const width = wide * (0.62 + R() * 0.75);
        const height = low + tall * swell * (0.7 + R() * 0.38);
        tower(out, R, { x, z: Z * (z + (R() - 0.5) * 0.12), base: -60, width, height: height + 60, lean: (R() - 0.4) * 0.16, minR: 3.4 });
        x += width * (0.42 + R() * 0.4);
      }
    }
  } else {
    // Fair-weather scraps: wide, shallow, ragged.
    for (const [x, y, w] of [[180, 92, 150], [610, 60, 84], [980, 120, 190], [1390, 70, 96], [1760, 96, 140]]) {
      for (let i = 0; i < 9; i++) {
        const t = (i / 8 - 0.5) * 2;
        const r = w * (0.3 - 0.17 * t * t) * (0.65 + R() * 0.5);
        bud(out, R, { x: x + t * w * 0.85 + (R() - 0.5) * 20, y: y + r * 0.2 + R() * 8, z: Z * (0.42 + R() * 0.16), r }, 5, 1);
      }
    }
  }
  return out.filter((s) => s.y + s.r > 0 && s.y - s.r < H);
}

// ---- Noise ---------------------------------------------------------------------------------

const PERM = new Float32Array(65536);
{
  const R = rng(5);
  for (let i = 0; i < 65536; i++) PERM[i] = R() * 2 - 1;
}
const cell = (x, y, z) => PERM[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & 65535];
/** Value noise in -1..1 that repeats every `period` cells in x. */
function noise(x, y, z, period) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let u = x - xi, v = y - yi, w = z - zi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const x0 = ((xi % period) + period) % period, x1 = (x0 + 1) % period;
  const a = cell(x0, yi, zi), b = cell(x1, yi, zi), c = cell(x0, yi + 1, zi), d = cell(x1, yi + 1, zi);
  const e = cell(x0, yi, zi + 1), f = cell(x1, yi, zi + 1), g = cell(x0, yi + 1, zi + 1), h = cell(x1, yi + 1, zi + 1);
  const p = a + (b - a) * u, q = c + (d - c) * u, r = e + (f - e) * u, s = g + (h - g) * u;
  const m = p + (q - p) * v, n = r + (s - r) * v;
  return m + (n - m) * w;
}

// ---- Volume --------------------------------------------------------------------------------
// Voxel index: x * H * D + y * D + z, with y up and z toward the viewer.

function fillSlab(name, dens, x0, x1) {
  const { H, D, soft } = LAYERS[name];
  const n = x1 - x0;
  const sd = new Float32Array(n * H * D).fill(1e3);
  for (const s of shapes(name)) {
    const pad = 9;
    const R = s.r + pad;
    for (const shift of [-W, 0, W]) {
      const cx = s.x + shift;
      const a = Math.max(x0, Math.ceil(cx - R)), b = Math.min(x1 - 1, Math.floor(cx + R));
      for (let x = a; x <= b; x++) {
        const dx2 = (x - cx) ** 2;
        const ry = Math.sqrt(R * R - dx2);
        for (let y = Math.max(0, Math.ceil(s.y - ry)), ye = Math.min(H - 1, Math.floor(s.y + ry)); y <= ye; y++) {
          const d2 = dx2 + (y - s.y) ** 2;
          const rz = Math.sqrt(Math.max(0, R * R - d2)) / ZP;
          const o = ((x - x0) * H + y) * D;
          for (let z = Math.max(0, Math.ceil(s.z / ZP - rz)), ze = Math.min(D - 1, Math.floor(s.z / ZP + rz)); z <= ze; z++) {
            const dist = Math.sqrt(d2 + (z * ZP - s.z) ** 2) - s.r;
            if (dist < sd[o + z]) sd[o + z] = dist;
          }
        }
      }
    }
  }
  const k = name === 'far' ? 0.5 : 1;
  const base = name === 'towers' ? 30 : name === 'far' ? 13 : 0;
  for (let i = 0, x = x0; x < x1; x++) {
    for (let y = 0; y < H; y++) {
      for (let z = 0; z < D; z++, i++) {
        let d = sd[i];
        if (d > 9 || d < -40) {
          if (d < 0 && y > base + 8) dens[(x * H + y) * D + z] = 255;
          if (d > 9 || y > base + 8) continue;
        }
        const Z = z * ZP;
        // Patches of the cloud fray while others stay crisp.
        const fray = smooth(-0.1, 0.7, noise(x / 64, y / 50, Z / 60, W / 64));
        d += noise(x / 16, y / 16, Z / 16, W / 16) * 4.6 * k + noise(x / 8, y / 8, Z / 8 + 9, W / 8) * 3 * k;
        d += noise(x / 4, y / 4, Z / 4 + 30, W / 4) * (1.4 + fray * 1.6) * k;
        let v = clamp(-d / (soft * (1 + fray * 2.2)) + 0.25);
        if (base) v *= smooth(base - 9, base + 5, y + noise(x / 32, 3, Z / 32, W / 32) * 7 + noise(x / 8, y / 8, Z / 8, W / 8) * 3);
        dens[(x * H + y) * D + z] = v * 255;
      }
    }
  }
}

// ---- Light ---------------------------------------------------------------------------------

const VIEW = 0.11; // how fast the cloud goes opaque, per px
// Light scatters many times inside a cloud. Three falloffs at once is a cheap stand-in for that.
const glow = (tau) => 0.66 * Math.exp(-tau * 0.085) + 0.25 * Math.exp(-tau * 0.018) + 0.09 * Math.exp(-tau * 0.004);
const GLOW = Float32Array.from({ length: 4096 }, (_, i) => glow(i / 2));

/** March a light front through the volume, slice by slice, along its main axis. */
function light(name, dens, pass) {
  const { H, D } = LAYERS[name];
  const out = new Float32Array(W * H);
  const at = (x, y) => (x * H + y) * D;
  const view = new Float32Array(D);
  // Weight of each voxel in the final picture: how much of it the viewer sees.
  const seeColumn = (o) => {
    let t = 1;
    for (let z = D - 1; z >= 0; z--) {
      const a = 1 - Math.exp((-dens[o + z] / 255) * VIEW * ZP);
      view[z] = t * a;
      t *= 1 - a;
    }
    return 1 - t;
  };
  if (pass === 'alpha') {
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) out[y * W + x] = seeColumn(at(x, y));
    return out;
  }
  const norm = (sum, a) => (a > 0.002 ? sum / a : 0);
  if (pass === 'left' || pass === 'right') {
    // The sun low to one side, a little above and in front.
    const s = pass === 'left' ? 1 : -1;
    const dy = 0.3, dz = 0.32 / ZP;
    let tau = new Float32Array(H * D), next = new Float32Array(H * D);
    // Go round once to warm up, because the layer wraps.
    for (let k = -400; k < W; k++) {
      const x = (((s > 0 ? k : W - 1 - k) % W) + W) % W;
      for (let y = 0; y < H; y++) {
        const o = at(x, y);
        const fy = Math.min(H - 1.001, y + dy), y0 = fy | 0, wy = fy - y0;
        for (let z = 0; z < D; z++) {
          const fz = Math.min(D - 1.001, z + dz), z0 = fz | 0, wz = fz - z0;
          const i = y0 * D + z0;
          const p = (tau[i] * (1 - wz) + tau[i + 1] * wz) * (1 - wy) + (tau[i + D] * (1 - wz) + tau[i + D + 1] * wz) * wy;
          next[y * D + z] = p * 0.9985 + dens[o + z] / 255;
        }
        if (k >= 0) {
          const a = seeColumn(o);
          if (a > 0.002) {
            let sum = 0;
            for (let z = 0; z < D; z++) if (view[z] > 1e-4) sum += view[z] * GLOW[Math.min(4095, (next[y * D + z] * 2) | 0)];
            out[y * W + x] = norm(sum, a);
          }
        }
      }
      [tau, next] = [next, tau];
    }
    return out;
  }
  if (pass === 'top' || pass === 'sky') {
    // The sun overhead, or the average of three soft slabs of open sky.
    const tilts = pass === 'top' ? [[0.12, 0.42]] : [[0.75, 0.35], [-0.75, 0.35], [0, 1.1]];
    for (const [dx, dzRaw] of tilts) {
      const dz = dzRaw / ZP;
      let tau = new Float32Array(W * D), next = new Float32Array(W * D);
      const x1 = Math.floor(dx), wx = dx - x1;
      for (let y = H - 1; y >= 0; y--) {
        for (let x = 0; x < W; x++) {
          const o = at(x, y);
          const a0 = ((x + x1 + W) % W) * D, a1 = ((x + x1 + 1 + W) % W) * D;
          for (let z = 0; z < D; z++) {
            const fz = Math.min(D - 1.001, z + dz), z0 = fz | 0, wz = fz - z0;
            const p = (tau[a0 + z0] * (1 - wz) + tau[a0 + z0 + 1] * wz) * (1 - wx) + (tau[a1 + z0] * (1 - wz) + tau[a1 + z0 + 1] * wz) * wx;
            next[x * D + z] = p * 0.998 + dens[o + z] / 255;
          }
          const a = seeColumn(o);
          if (a > 0.002) {
            let sum = 0;
            const soft = pass === 'sky';
            for (let z = 0; z < D; z++) {
              if (view[z] < 1e-4) continue;
              const t = next[x * D + z];
              sum += view[z] * (soft ? 0.6 * Math.exp(-t * 0.022) + 0.4 * Math.exp(-t * 0.005) : GLOW[Math.min(4095, (t * 2) | 0)]);
            }
            out[y * W + x] += norm(sum, a) / tilts.length;
          }
        }
        [tau, next] = [next, tau];
      }
    }
    return out;
  }
  // The sun behind the cloud: only thin edges glow.
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) {
      const o = at(x, y);
      const a = seeColumn(o);
      if (a < 0.002) continue;
      let tau = 0, sum = 0;
      for (let z = 0; z < D; z++) {
        tau += (dens[o + z] / 255) * ZP;
        sum += view[z] * (0.75 * Math.exp(-tau * 0.06) + 0.25 * Math.exp(-tau * 0.012));
      }
      out[y * W + x] = norm(sum, a);
    }
  }
  return out;
}

/** High ice cloud: long combed streaks, one channel, wraps both ways. */
function cirrus(w, h) {
  const out = new Float32Array(w * h);
  const n = (x, y, p, s) => noise(x * p, y * p, s, p);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = i / w, y = j / h;
      const wrapY = (f) => f(y) * (1 - smooth(0.75, 1, y)) + f(y - 1) * smooth(0.75, 1, y);
      out[j * w + i] = wrapY((v) => {
        const wx = x + 0.05 * n(x, v, 4, 1) + 0.018 * n(x, v, 9, 2);
        const wv = v + 0.09 * n(x, v, 3, 3) + 0.03 * n(x, v, 8, 4);
        let a = 0, amp = 0.5;
        for (let o = 0, p = 3; o < 6; o++, p *= 2) {
          a += amp * (1 - Math.abs(noise(wx * p, wv * p * 3.2, 10 + o, p)));
          amp *= 0.56;
        }
        const mask = smooth(-0.25, 0.75, n(x, v, 3, 20) + 0.4 * n(x, v, 7, 21));
        return Math.pow(clamp((a - 0.62) * 2.1), 1.6) * mask;
      });
    }
  }
  return out;
}

// Images run top down and the volume runs bottom up. Colour past the cloud's edge is filled
// from its neighbours so linear filtering and compression never pull in black.
function toBytes(name, pass, src, alpha) {
  const { H } = LAYERS[name];
  const bytes = Buffer.alloc(W * H);
  if (pass === 'alpha') {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) bytes[(H - 1 - y) * W + x] = clamp(src[y * W + x]) * 255;
    return bytes;
  }
  let val = Float32Array.from(src, (v, i) => v * Math.min(1, alpha[i] * 4));
  let wt = Float32Array.from(alpha, (a) => Math.min(1, a * 4));
  for (const step of [1, 2, 4, 8, 16, 32]) {
    const v2 = val.slice(), w2 = wt.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (wt[i] > 0.5) continue;
      let a = 0, b = 0;
      for (const [ox, oy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const yy = y + oy;
        if (yy < 0 || yy >= H) continue;
        const j = yy * W + ((x + ox + W) % W);
        a += val[j]; b += wt[j];
      }
      if (b > 0) { v2[i] = val[i] + (a / b) * (1 - wt[i]); w2[i] = Math.min(1, wt[i] + b); if (w2[i] > 0) v2[i] = v2[i] / Math.max(wt[i] + (1 - wt[i]), 1e-3) * w2[i]; }
    }
    val = v2; wt = w2;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    bytes[(H - 1 - y) * W + x] = clamp(wt[i] > 0 ? val[i] / wt[i] : 0.5) * 255;
  }
  return bytes;
}

// ---- Run -----------------------------------------------------------------------------------

if (!isMainThread) {
  const { job, name, buffer, x0, x1, pass } = workerData;
  if (job === 'fill') fillSlab(name, new Uint8Array(buffer), x0, x1);
  if (job === 'light') parentPort.postMessage(light(name, new Uint8Array(buffer), pass));
  if (job === 'bytes') parentPort.postMessage(toBytes(name, pass, workerData.src, workerData.alpha));
  if (job === 'cirrus') parentPort.postMessage(cirrus(2048, 512));
} else {
  const { default: sharp } = await import('sharp');
  const args = process.argv.slice(2);
  const p = args.indexOf('--preview');
  const preview = p >= 0 ? args.splice(p, 2)[1] : null;
  const outdir = args[0] ?? 'static/sky';
  const only = process.env.ONLY?.split(',');
  const run = (data) =>
    new Promise((resolve, reject) => {
      let result;
      new Worker(new URL(import.meta.url), { workerData: data }).on('message', (m) => (result = m)).on('error', reject).on('exit', () => resolve(result));
    });

  const tiles = {};
  const streaksJob = only ? null : run({ job: 'cirrus' });
  await Promise.all((only ?? Object.keys(LAYERS)).map(async (name) => {
    const { H, D } = LAYERS[name];
    const buffer = new SharedArrayBuffer(W * H * D);
    const slabs = 16;
    let k = 0;
    await Promise.all(
      Array.from({ length: name === 'towers' || name === 'deck' ? 8 : 2 }, async () => {
        for (let i; (i = k++) < slabs; ) await run({ job: 'fill', name, buffer, x0: (i * W) / slabs, x1: ((i + 1) * W) / slabs });
      }),
    );
    const lit = await Promise.all(PASSES.map((pass) => run({ job: 'light', name, buffer, pass })));
    tiles[name] = Object.fromEntries(PASSES.map((pass, i) => [pass, lit[i]]));
    console.log(name, 'done', process.uptime().toFixed(1) + 's');
  }));

  const bytes = Object.fromEntries(await Promise.all(Object.keys(tiles).map(async (name) => [name, await Promise.all(PASSES.map((pass) => run({ job: 'bytes', name, pass, src: tiles[name][pass], alpha: tiles[name].alpha })))])));

  if (preview) {
    mkdirSync(preview, { recursive: true });
    for (const name of Object.keys(tiles)) {
      const { H } = LAYERS[name];
      const c = Object.fromEntries(PASSES.map((pass, i) => [pass, bytes[name][i]]));
      const looks = { side: [0, 1, 0, 0.0, 0.5], noon: [0, 0.2, 0.9, 0, 0.5], back: [0, 0, 0, 1.2, 0.3] };
      for (const [look, [l, r, t, b, s]] of Object.entries(looks)) {
        const rgb = Buffer.alloc(W * H * 3);
        for (let i = 0; i < W * H; i++) {
          const a = c.alpha[i] / 255;
          const sun = (l * c.left[i] + r * c.right[i] + t * c.top[i] + b * c.back[i]) / 255;
          const sky = (s * c.sky[i]) / 255;
          const C = [sun * 0.8 + sky * 0.25 + 0.05, sun * 0.7 + sky * 0.35 + 0.07, sun * 0.6 + sky * 0.5 + 0.12];
          const B = [0.1, 0.28, 0.55];
          for (let q = 0; q < 3; q++) rgb[i * 3 + q] = 255 * Math.pow(clamp(C[q] * a + B[q] * B[q] * (1 - a)), 1 / 2.2);
        }
        await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).png().toFile(path.join(preview, `${name}-${look}.png`));
      }
    }
  }

  // Two columns of 2048. Rows: each layer x3, then in clouds.webp cirrus on the left.
  mkdirSync(outdir, { recursive: true });
  for (const [file, names] of Object.entries(FILES)) {
    if (!names.every((name) => bytes[name])) continue;
    const layers = [];
    let top = 0;
    for (const name of names) {
      const { H } = LAYERS[name];
      PASSES.forEach((pass, i) => layers.push({ input: Buffer.from(bytes[name][i]), raw: { width: W, height: H, channels: 1 }, left: (i % 2) * W, top: top + (i >> 1) * H }));
      top += H * 3;
    }
    if (file === 'clouds.webp') {
      const streaks = await (streaksJob ?? run({ job: 'cirrus' }));
      layers.push({ input: Buffer.from(streaks.map((v) => clamp(v) * 255)), raw: { width: 2048, height: 512, channels: 1 }, left: 0, top });
      top += 512;
    }
    const atlas = await sharp({ create: { width: W * 2, height: top, channels: 3, background: '#000' } }).composite(layers).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
    const info = await sharp(atlas.data, { raw: { width: W * 2, height: top, channels: atlas.info.channels } }).webp({ quality: 70, effort: 4 }).toFile(path.join(outdir, file));
    console.log(file, info.width, info.height, `${(info.size / 1024).toFixed(0)} KB`, process.uptime().toFixed(1) + 's');
  }
}
