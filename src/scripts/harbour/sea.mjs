// Where on the page there is water to sail: how far every spot is from land, stone, words and the ships' lanes, and the way by
// water from one to another.
import { track } from '../sail.mjs';

/** A generator, as this takes a moment: it stops between its parts. */
export function* chart(page, land, stones) {
  const size = 4, w = Math.ceil(page.wide / size), h = Math.ceil(page.high / size), { unit, left, top } = page;
  /** Pixels from every square to the nearest thing drawn by `paint`, up to 90. */
  const far = (paint) => {
    const sheet = document.createElement('canvas'), pen = sheet.getContext('2d', { willReadFrequently: true }); sheet.width = w; sheet.height = h; paint(pen);
    const dots = pen.getImageData(0, 0, w, h).data, out = new Float32Array(w * h).fill(90), D = size, X = size * Math.SQRT2;
    for (let i = 0; i < out.length; i++) if (dots[i * 4 + 3] > 70) out[i] = 0;
    for (let i = w + 1; i < out.length; i++) out[i] = Math.min(out[i], out[i - 1] + D, out[i - w] + D, out[i - w - 1] + X, out[i - w + 1] + X);
    for (let i = out.length - w - 2; i >= 0; i--) out[i] = Math.min(out[i], out[i + 1] + D, out[i + w] + D, out[i + w + 1] + X, out[i + w - 1] + X);
    return out;
  };
  const ground = (pen) => { pen.setTransform(unit / size, 0, 0, unit / size, left / size, top / size); pen.fill(new Path2D(land), 'evenodd'); pen.lineWidth = 6 / unit; pen.stroke(new Path2D(stones)); };
  const words = (pen) => { for (const [a, b, c, d] of [...page.rects, ...page.whole]) pen.fillRect(a / size, b / size, (c - a) / size, (d - b) / size); };
  const shore = far(ground); yield; const text = far(words); yield; const all = shore.map((d, i) => Math.min(d, text[i])); let ships = null;
  const at = (field, x, y) => { const c = Math.min(w - 2, Math.max(0, x / size - 0.5)), r = Math.min(h - 2, Math.max(0, y / size - 0.5)), i = Math.floor(r) * w + Math.floor(c), p = c % 1, q = r % 1; return (field[i] * (1 - p) + field[i + 1] * p) * (1 - q) + (field[i + w] * (1 - p) + field[i + w + 1] * p) * q; };
  const slope = (field, x, y) => { const a = at(field, x + 4, y) - at(field, x - 4, y), b = at(field, x, y + 4) - at(field, x, y - 4), n = Math.hypot(a, b) || 1; return [a / n, b / n]; };
  const need = 11 * Math.max(0.75, Math.min(1, unit)), wet = new Uint8Array(w * h);
  for (let i = 0; i < wet.length; i++) { if (i % 4096 === 4095) yield; const x = ((i % w) + 0.5) * size, y = (Math.floor(i / w) + 0.5) * size; wet[i] = +(shore[i] > need && text[i] > need * 1.6 && x > 14 && x < page.end - 14 && page.water(x, y) > 0.06); }
  const cell = (x, y) => { const c = Math.floor(x / size), r = Math.floor(y / size); return c >= 0 && r >= 0 && c < w && r < h ? r * w + c : -1; };
  /** The ships' lanes are always good water, narrow as they are in places. */
  const allow = (lanes) => {
    ships = far((pen) => { pen.lineWidth = 1; for (const lane of lanes) { pen.beginPath(); for (let s = 0; s <= lane.long; s += 6) { const [x, y] = lane.at(s); pen.lineTo(x / size, y / size); } pen.stroke(); } });
    for (const lane of lanes) for (let s = 0; s <= lane.long; s += 2) { const [x, y] = lane.at(s), i = cell(x, y); if (i >= 0 && x > 60 && x < page.end - 14) wet[i] = 1; }
  };
  const open = (x, y) => { const i = cell(x, y); return i >= 0 && !!wet[i]; };
  /** The nearest good water to a spot that is itself water, if it is close by. */
  const nearby = (x, y, room = 16) => {
    if (at(shore, x, y) < 3 || at(all, x, y) < 3 || !(page.water(x, y) > 0.05)) return;
    for (let r = 0; r <= room; r += 4) for (let k = 0; k < 12; k++) { const p = [x + r * Math.cos(k * 0.5236), y + r * Math.sin(k * 0.5236)]; if (open(...p)) return p; if (!r) break; }
  };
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
  return { open, allow, nearby, way, straight, lane: (x, y) => at(ships, x, y), land: (x, y) => at(shore, x, y), off: (x, y) => slope(shore, x, y), words: (x, y) => at(text, x, y), aside: (x, y) => slope(text, x, y) };
}
