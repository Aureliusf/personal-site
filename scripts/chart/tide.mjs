// The tide through Government Cut, worked out: the shallow water equations on the real coast, jetties and charted depths.
//   node scripts/chart/tide.mjs <strip.json> <bed.bin> <run.bin> [hours] [head]
// A grid of square cells holds the depth of the water in the middle of each cell and the speed across its sides. Water does
// not pass a side that touches land. The bay is raised and lowered against the sea, as the tide does, and the rest follows: the
// slope of the surface drives the water, the bed and the shores hold it back, and it carries its own spin along, which is
// what makes eddies. Simplified: one layer of water, no wind, waves, Gulf Stream or turning of the earth, depths that
// do not change with the tide, water off the shelf no deeper than 60 metres, and gravity at a quarter, which slows the ripples on the surface and not the current.
import { readFileSync, writeFileSync } from 'node:fs';

const [conf, bedFile, out, hours = 19.7, head = 0.7, W = 857, rough = 0.0028, stirring = 0.011] = process.argv.slice(2), P = JSON.parse(readFileSync(conf, 'utf8')), D = P.bed.metres;
const raw = readFileSync(bedFile), chart = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), w = +W, h = chart.length / w, N = w * h;
const G = 9.81 / 4, STEP = 0.9, TIDE = 12.4206 * 3600;
// Waves run too fast for these steps over the deepest water, off the shelf, so it counts as 60 metres deep. The tide hardly moves there.
const deep = Float64Array.from(chart, (z) => (z ? Math.min(60, Math.max(1.2, z + 0.4)) : 0)), wet = Uint8Array.from(deep, (z) => +(z > 0));
// Charted steps are softened a little: the bed has slopes and not stairs.
for (let k = 0; k < 3; k++) { const was = deep.slice(); for (let i = w; i < N - w; i++) if (wet[i]) { let s = 2 * was[i], n = 2; for (const j of [i - 1, i + 1, i - w, i + w]) if (wet[j]) { s += was[j]; n++; } deep[i] = s / n; } }
// Edges of the sheet: the bay on one side of the beach and Virginia Key, the sea on the other.
const kind = new Uint8Array(N), lon = (c) => P.bed.from[1] + ((c + 0.5) / w) * (P.bed.to[1] - P.bed.from[1]);
for (let i = 0; i < N; i++) {
  const c = i % w, r = (i / w) | 0, up = P.bed.to[0] - ((r + 0.5) / h) * (P.bed.to[0] - P.bed.from[0]);
  // The far bay is so wide that it acts as a basin: it has the level of the tide all over.
  if (wet[i] && lon(c) < -80.139 && r < h / 2 + 90 && (lon(c) < -80.171 || up > 25.7845)) kind[i] = 1;
  else if (wet[i] && lon(c) < -80.16 && (c < 12 || r > h - 12)) kind[i] = 1;
  else if (wet[i] && (c > w - 8 || r < 6 || r > h - 7)) kind[i] = 2;
}

const eta = new Float64Array(N), u = new Float64Array(N), v = new Float64Array(N), hu = new Float64Array(N), hv = new Float64Array(N), q = new Float64Array(N), B = new Float64Array(N), du = new Float64Array(N), dv = new Float64Array(N), lift = new Float64Array(N), hadU = new Float64Array(N), hadV = new Float64Array(N);
// u[i] is the speed east across the side between i and i+1, v[i] the speed south across the side between i and i+w.
const openU = new Uint8Array(N), openV = new Uint8Array(N);
for (let i = 0; i < N; i++) { openU[i] = +(wet[i] && (i + 1) % w && wet[i + 1]); openV[i] = +(i + w < N && wet[i] && wet[i + w]); }
const deepU = Float64Array.from(u, (_, i) => (openU[i] ? (deep[i] + deep[i + 1]) / 2 : 1)), deepV = Float64Array.from(v, (_, i) => (openV[i] ? (deep[i] + deep[i + w]) / 2 : 1));
// How many of the four cells round a corner are wet, for the drag of the shore.
const corner = new Uint8Array(N); for (let i = 0; i < N - w - 1; i++) corner[i] = wet[i] + wet[i + 1] + wet[i + w] + wet[i + w + 1];
// Fine eddies that this grid is too coarse for stir the larger ones: a weak random push where the current is strong, always
// without net flow. That and the head of water between bay and sea,
// chosen so that the cut runs as fast as NOAA predicts at station MIH0901, are the two things put in by hand.
const STIR = +stirring, K = 14; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const gw = Math.ceil(w / K) + 3, gh = Math.ceil(h / K) + 3, knots = Float64Array.from({ length: gw * gh }, rnd), stir = new Float64Array(N);
const spline = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], S = Array.from({ length: K }, (_, k) => spline(k / K));
const restir = () => { for (let k = 0; k < knots.length; k++) knots[k] = knots[k] * 0.9 + rnd() * 0.75; for (let i = 0; i < N; i++) if (wet[i]) { const c = i % w, r = (i / w) | 0, a = (c / K) | 0, b = (r / K) | 0, X = S[c % K], Y = S[r % K]; let s = 0; for (let m = 0; m < 4; m++) for (let n = 0; n < 4; n++) s += X[n] * Y[m] * knots[Math.min(gh - 1, b + m) * gw + Math.min(gw - 1, a + n)]; stir[i] = s * Math.min(2, u[i] * u[i] + v[i] * v[i]) * STIR * K * 3; } };

/** Spin on its way from one corner to the next, mostly as it was where the water comes from. */
const carried = (far, near, next) => (2 * next + 5 * near - far) / 6;
const VISC = 1.2, CALM = (0.04 * D * D) / STEP, SMAG = (0.2 * D) ** 2, side = 0.5;
function step(bay) {
  for (let i = 0; i < N; i++) { hu[i] = openU[i] ? u[i] * deepU[i] : 0; hv[i] = openV[i] ? v[i] * deepV[i] : 0; }
  for (let i = w + 1; i < N; i++) if (wet[i]) {
    eta[i] -= (STEP / D) * (hu[i] - hu[i - 1] + hv[i] - hv[i - w]);
    if (kind[i]) eta[i] += ((kind[i] === 1 ? bay : 0) - eta[i]) * 0.2;
    // The second part calms ripples of the surface as short as a cell and leaves the current alone.
    B[i] = (u[i] * u[i] + u[i - 1] * u[i - 1] + v[i] * v[i] + v[i - w] * v[i - w]) / 4;
    lift[i] = G * eta[i] - (CALM * (u[i] - u[i - 1] + v[i] - v[i - w])) / D;
  }
  // The part that carries the current along is taken half a step ahead, or it would grow without end.
  // Spin at each corner. A shore holds the water beside it by half: a cell is wider than the slack water at a real wall.
  for (let i = 0; i < N - w; i++) { const k = corner[i]; q[i] = k ? ((v[i + 1] - v[i] - u[i + w] + u[i]) / D) * (k === 4 ? 1 : side) : 0; }
  for (let i = 2 * w; i < N - w - 1; i++) {
    if (openU[i]) {
      const V = (v[i] + v[i + 1] + v[i - w] + v[i - w + 1]) / 4, H = deepU[i], s = Math.sqrt(u[i] * u[i] + V * V);
      const nu = VISC + SMAG * Math.abs(q[i] + q[i - w]) / 2;
      const push = (V > 0 ? carried(q[i - 2 * w], q[i - w], q[i]) : carried(q[i + w], q[i], q[i - w])) * V - (B[i + 1] - B[i]) / D - (nu * (q[i] - q[i - w])) / D + (stir[i] + stir[i + 1] - stir[i - w] - stir[i - w + 1]) / 4 / D;
      du[i] = (u[i] + STEP * (1.5 * push - 0.5 * hadU[i] - (lift[i + 1] - lift[i]) / D)) / (1 + (STEP * rough * s) / H + (kind[i] ? 0.02 : 0)); hadU[i] = push;
    }
    if (openV[i]) {
      const U = (u[i] + u[i - 1] + u[i + w] + u[i + w - 1]) / 4, H = deepV[i], s = Math.sqrt(v[i] * v[i] + U * U);
      const nu = VISC + SMAG * Math.abs(q[i] + q[i - 1]) / 2;
      const push = -(U > 0 ? carried(q[i - 2], q[i - 1], q[i]) : carried(q[i + 1], q[i], q[i - 1])) * U - (B[i + w] - B[i]) / D + (nu * (q[i] - q[i - 1])) / D - (stir[i] + stir[i + w] - stir[i - 1] - stir[i + w - 1]) / 4 / D;
      dv[i] = (v[i] + STEP * (1.5 * push - 0.5 * hadV[i] - (lift[i + w] - lift[i]) / D)) / (1 + (STEP * rough * s) / H + (kind[i] ? 0.02 : 0)); hadV[i] = push;
    }
  }
  u.set(du); v.set(dv);
}

const place = (lat, long) => ((((P.bed.to[0] - lat) / (P.bed.to[0] - P.bed.from[0])) * h) | 0) * w + ((((long - P.bed.from[1]) / (P.bed.to[1] - P.bed.from[1])) * w) | 0);
const stations = { MIH0901: [25.76405, -80.13394], MIH0802: [25.760429, -80.126877], MIH0804: [25.7646, -80.137428], MIH0805: [25.767771, -80.143417], MIH0808: [25.77335, -80.156921], MIH0806: [25.765779, -80.145821] };
// What the page needs: the part of the sheet that it can show, a frame every two and a half minutes.
const [c0, r0, cw, rh] = P.bed.keep, frames = [], series = [], EACH = Math.round(150 / STEP);
const total = Math.round((hours * 3600) / STEP), from = Math.round((TIDE * 0.46) / STEP), began = Date.now();
for (let k = 0; k <= total; k++) {
  const time = k * STEP, phase = (2 * Math.PI * time) / TIDE;
  if (k % Math.round(48 / STEP) === 0) restir();
  // NOAA's ebb is a little stronger than its flood.
  const pull = -Math.sin(phase); step(head * (pull > 0 ? pull : 0.94 * pull) * Math.min(1, time / 3600));
  if (k % EACH === 0) {
    const row = Object.values(stations).map(([a, b]) => { const i = place(a, b); return [(u[i] + u[i - 1]) / 2, (v[i] + v[i - w]) / 2]; });
    series.push([time, ...row.flat()]);
    if (!Number.isFinite(row[0][0])) throw Error(`it blew up after ${time} s`);
    if (k >= from) { const f = new Float32Array(cw * rh * 2); for (let r = 0; r < rh; r++) for (let c = 0; c < cw; c++) { const i = (r0 + r) * w + c0 + c, o = (r * cw + c) * 2; if (wet[i]) { f[o] = (u[i] + u[i - 1]) / 2; f[o + 1] = (v[i] + v[i - w]) / 2; } else f[o] = NaN; } frames.push([time, f]); }
    if (process.env.SNAP && k % (EACH * 12) === 0) writeFileSync(`${process.env.SNAP}-${Math.round(time / 60)}.bin`, Buffer.concat([Buffer.from(Float32Array.from(u, (a, i) => (wet[i] ? (a + (u[i - 1] || 0)) / 2 : NaN)).buffer), Buffer.from(Float32Array.from(v, (a, i) => (a + (v[i - w] || 0)) / 2).buffer)]));
  }
}
writeFileSync(out, Buffer.concat(frames.map(([, f]) => Buffer.from(f.buffer))));
writeFileSync(`${out}.json`, JSON.stringify({ stations: Object.keys(stations), series, times: frames.map(([t]) => t), keep: [c0, r0, cw, rh], w, h, tide: TIDE }));
console.log(total, 'steps', ((Date.now() - began) / 1000).toFixed(0), 's', frames.length, 'frames');
