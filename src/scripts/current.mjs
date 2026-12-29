// Draws the tide round Government Cut on a canvas: the four bars of a terminal spinner on a square grid, each lying along the
// water. scripts/chart/tide.mjs worked the current out and scripts/chart/pack.py packed it. A bar turns when the water under it
// turns, and is heavier when the water is faster. The bars stay where they are. What goes with the water is light: patches that
// drift as a float would, and disturbances from the boat or a hand. Nothing moves here but with the computed current.
import { chance, ease } from './page.mjs';

const BARS = '|/-\\', EIGHTH = Math.PI / 4;
/** How much faster than the real tide: an hour goes by in seven and a half seconds. */
export const FASTER = 480;
/** The computed current times this is what the page shows, in ink and in the way that light drifts, everywhere and always. */
const MORE = 2.5;
/** Metres to one unit of the chart. */
const METRES = 7.4;
/** The steps of ink, from the least speed shown in metres a second: weight, strength, how much bolder than the font, second ink. */
const INKS = [[0, 600, 0.62, 0.3], [0.05, 600, 0.68, 0.38], [0.1, 600, 0.74, 0.46], [0.18, 600, 0.82, 0.56], [0.28, 600, 0.9, 0.68], [0.42, 600, 0.95, 0.8], [0.6, 900, 0.95, 0.76], [0.85, 900, 1, 0.86], [1.2, 900, 1, 1], [1.6, 900, 1, 1.15], [2, 900, 1, 1, 1]];
/** The strength of a bar that no light is on, and how many steps there are from there to full. */
const DIM = 0.36, SHADES = 11;
/** What a hand and a hull do to the water, in metres a second. */
const HAND = 0.4, HULL = 0.2;

/** The packed tide: for each part of the water a mean current and patterns that come and go, at points `step` apart. */
export function* unpack(bytes) {
  const parts = [];
  for (let from = 0; from < bytes.byteLength;) {
    const [x0, y0, step, nx, ny, many, moments, still] = new Int16Array(bytes, from, 8), mask = new Uint8Array(bytes, from + 16, Math.ceil((nx * ny) / 8)), all = new Int8Array(bytes, from + 16 + mask.length);
    const place = new Int32Array(nx * ny).fill(-1); let wet = 0;
    for (let i = 0; i < place.length; i++) if (mask[i >> 3] & (128 >> (i & 7))) place[i] = wet++;
    // Every point has a scale of its own, so that slow water is as exact as fast water.
    let i = wet; const scales = Float64Array.from(all.subarray(0, wet), (q) => 2 ** (q / 8) / 1e5), patterns = new Float32Array((many + 1) * 2 * wet), beats = new Float32Array(many * moments);
    for (let from = 0; from < patterns.length; from += wet) { for (let k = 0; k < wet; k++) patterns[from + k] = all[i++] * scales[k]; yield; }
    for (let k = 0; k < many; k++) for (let n = 0, sum = 0; n < moments; n++) { sum = ((sum + all[i++] + 384) & 255) - 128; beats[k * moments + n] = sum * 0.04; }
    parts.push({ x0, y0, step, nx, ny, many, moments, still, place, wet, patterns, beats, flow: new Float32Array(2 * wet) });
    from += 16 + mask.length + i; from += from % 2;
  }
  return parts;
}

/** The four points round a place that are water, and how much each counts there: `[i, share, i, share, ...]`. */
function round(tide, x, y) {
  const u = (x - tide.x0) / tide.step, v = (y - tide.y0) / tide.step, c = Math.floor(u), r = Math.floor(v), p = u - c, q = v - r;
  if (c < 0 || r < 0 || c + 1 >= tide.nx || r + 1 >= tide.ny) return;
  const near = []; let sum = 0;
  for (let k = 0; k < 4; k++) { const i = tide.place[(r + (k >> 1)) * tide.nx + c + (k & 1)], share = (k & 1 ? p : 1 - p) * (k >> 1 ? q : 1 - q); if (i >= 0) { near.push(i, share); sum += share; } }
  if (sum < 0.05) return;
  for (let k = 1; k < near.length; k += 2) near[k] /= sum;
  return near;
}
const flowing = ({ flow, wet }, near, way) => { let sum = 0; for (let k = 0; k < near.length; k += 2) sum += flow[near[k] + way * wet] * near[k + 1]; return sum; };

export function current(canvas, tides) {
  const pen = canvas.getContext('2d'), narrow = matchMedia('(max-width: 40em)'), views = JSON.parse(canvas.dataset.cells);
  let ratio = 1, wide = 0, high = 0, made = '', last = '', stamps = null, size = 0, bars = [], grid = [], cols = 0, x0 = 0, y0 = 0, pitch = 0, unit = 1, left = 0, top = 0, floats = [], stirred = [], births = 0, asked = -1;

  /** Every bar in every ink, once, to be stamped from there. */
  const cut = (pitch, ratio) => {
    const { color, outlineColor, fontFamily } = getComputedStyle(canvas), key = [color, outlineColor, pitch, ratio].join(); if (key === made) return; made = key;
    size = Math.ceil(pitch * ratio) + 2; stamps = document.createElement('canvas'); stamps.width = size * 4; stamps.height = size * INKS.length;
    const ink = stamps.getContext('2d'); ink.textAlign = 'center';
    INKS.forEach(([, weight, strength, bold, second = 0], row) => { for (let bar = 0; bar < 4; bar++) {
      ink.setTransform(ratio, 0, 0, ratio, (bar + 0.5) * size, (row + 0.5) * size);
      // A level bar is the shortest of the four in the font, so it is set larger to weigh the same.
      ink.font = `${weight} ${bar === 2 ? 16 : 12}px ${fontFamily}`; ink.fillStyle = ink.strokeStyle = 'rgb(0 0 0)'; ink.lineWidth = bold;
      const low = bar === 2 ? 5.47 : 4.05; ink.globalAlpha = 1;
      for (const [k, colour] of [color, outlineColor].entries()) { if (k && !second) continue; ink.globalAlpha = k ? second : strength; ink.fillStyle = ink.strokeStyle = colour; ink.fillText(BARS[bar], 0, low); ink.strokeText(BARS[bar], 0, low); }
    } });
    // A picture is quicker to stamp from than a canvas.
    const sheet = stamps; createImageBitmap(sheet).then((picture) => { if (stamps === sheet) stamps = picture; }, () => {});
  };

  /** Works out the current `t` seconds in. Between two moments the patterns pass smoothly from the one to the next, and from the
   * last moment to the first. */
  const flood = (t) => {
    if (asked === t) return; asked = t;
    for (const { many, moments, beats, wet, patterns, flow } of tides) {
      const n = (((t * FASTER) / 44714) * moments) % moments, i = Math.floor(n), f = n - i;
      const [a, b, c, d] = [-0.5 * f + f * f - 0.5 * f ** 3, 1 - 2.5 * f * f + 1.5 * f ** 3, 0.5 * f + 2 * f * f - 1.5 * f ** 3, -0.5 * f * f + 0.5 * f ** 3];
      flow.set(patterns.subarray(0, 2 * wet));
      for (let k = 0; k < many; k++) {
        const at = k * moments, now = a * beats[at + ((i + moments - 1) % moments)] + b * beats[at + i] + c * beats[at + ((i + 1) % moments)] + d * beats[at + ((i + 2) % moments)];
        for (let m = 0, from = (k + 1) * 2 * wet; m < 2 * wet; m++) flow[m] += now * patterns[from + m];
      }
    }
  };
  /** Finds the places of the bars on a page that has been looked over, a row at a time. What is on the screen stays until the last. */
  const measure = function* (page, t) {
    const view = views[narrow.matches ? 'phone' : 'wide'], { unit: one, left: west, top: north } = page, step = view.pitch * one, across = view.rows[0].reduce((sum, run) => sum + run, 0), found = [], places = [];
    cut(step, Math.min(2, devicePixelRatio)); yield;
    for (const [r, runs] of view.rows.entries()) { let c = 0; runs.forEach((run, k) => { for (let n = 0; n < run; n++, c++) {
      const ux = view.from + (c + 0.5) * view.pitch, uy = view.top + (r + 0.5) * view.pitch, x = west + ux * one, y = north + uy * one;
      if (!(k % 2) || x < 6 || x > page.end - 6) continue;
      // Away from the chart there are fewer bars, and paler ones, and none where the current was not worked out.
      const much = page.water(x, y) * ease((ux + 525) / 130); if (much < 0.02 || chance(c, r) > much * 1.25) continue;
      const room = page.clear(x, y); if (room < step * 0.85) continue;
      const near = page.loose(x, y, 4, 60); if (chance(r + 40, c) > 0.12 + near * 1.1) continue;
      let shares; const tide = tides.find((part) => (shares = round(part, ux, uy))); if (!tide) continue;
      places[r * across + c] = found.length;
      found.push({ x, y, tide, shares, seen: (0.3 + 0.7 * much) * (0.45 + 0.55 * near), light: 0, u: 0, v: 0, du: 0, dv: 0, ink: 0, bar: -1, shade: -1 });
    } }); yield; }
    flood(t); yield;
    ({ unit, left, top, wide, high } = page); ratio = Math.min(2, devicePixelRatio); pitch = step; bars = found; grid = places; cols = across; x0 = left + view.from * unit; y0 = top + view.top * unit;
    canvas.width = Math.round(wide * ratio); canvas.height = Math.round(high * ratio);
    last = ''; stirred = []; births = 0;
    floats = Array.from({ length: Math.round((bars.length * pitch * pitch) / 2700) }, () => born({}, true));
  };

  /** Calls `give` for every bar less than `room` from a point, with how near it is, from 0 to 1. */
  const around = (x, y, room, give) => {
    const from = Math.max(0, Math.ceil((x - room - x0) / pitch - 0.5)), to = Math.min(cols - 1, Math.floor((x + room - x0) / pitch - 0.5));
    for (let r = Math.max(0, Math.ceil((y - room - y0) / pitch - 0.5)), end = (y + room - y0) / pitch - 0.5; r <= end; r++) for (let c = from; c <= to; c++) {
      const bar = bars[grid[r * cols + c]]; if (!bar) continue;
      const dx = bar.x - x, dy = bar.y - y, near = 1 - (dx * dx + dy * dy) / (room * room); if (near > 0) give(bar, near * near, dx, dy);
    }
  };
  /** The current at a point of the page, in pixels a second. Nothing where there is no water. */
  const at = (x, y) => { let near; const tide = tides.find((one) => (near = round(one, (x - left) / unit, (y - top) / unit))), by = (FASTER * MORE * unit) / METRES; return tide && [flowing(tide, near, 0) * by, flowing(tide, near, 1) * by]; };
  /** Takes a thing along with the water for `gone` seconds. False when it has left the water. */
  const carry = (thing, gone) => {
    const ux = (thing.x - left) / unit, uy = (thing.y - top) / unit, by = ((FASTER * MORE * unit) / METRES) * gone; let near;
    const tide = tides.find((one) => (near = round(one, ux, uy))); if (!tide) return false;
    // Half the way first, and then the whole way by the current there, so that it goes round an eddy and not out of it.
    const half = by / unit / 2, there = round(tide, ux + flowing(tide, near, 0) * half, uy + flowing(tide, near, 1) * half) ?? near;
    thing.x += flowing(tide, there, 0) * by; thing.y += flowing(tide, there, 1) * by; return true;
  };
  /** A patch of light starts at one of the bars, comes up slowly, and goes out again after a while. */
  const born = (one, amid) => {
    const n = ++births, bar = bars[Math.floor(chance(n, 3) * bars.length)];
    if (bar) { one.x = bar.x + (chance(n, 5) - 0.5) * 2 * pitch; one.y = bar.y + (chance(n, 7) - 0.5) * 2 * pitch; }
    one.room = pitch * (2 + 1.9 * chance(n, 11)); one.life = 9 + 9 * chance(n, 13); one.age = amid ? one.life * chance(n, 17) : 0; one.much = 0.55 + 0.45 * chance(n, 19);
    return one;
  };

  /** Disturbed water: it goes with the current and settles as it does. `turn` makes it curl back at its sides. */
  const disturb = (x, y, u, v, room, life, turn = 0) => { stirred.push({ x, y, u, v, room, life, turn, age: 0 }); if (stirred.length > 140) stirred.shift(); };
  /** A hand goes through the water from one point to the next. */
  const stir = (ax, ay, bx, by, time) => {
    const long = Math.hypot(bx - ax, by - ay); if (long < 1) return;
    const was = stirred.at(-1), much = HAND * Math.min(1, 0.35 + long / time / 500); if (was?.turn && was.age < 0.1 && Math.hypot(was.x - bx, was.y - by) < 22) return;
    for (let k = 1, n = Math.min(8, Math.ceil(long / 26)); k <= n; k++) disturb(ax + (k / n) * (bx - ax), ay + (k / n) * (by - ay), (much * (bx - ax)) / long, (much * (by - ay)) / long, 62, 2.2, 2.4);
  };
  /** A touch pushes the water away on all sides. */
  const ring = (x, y) => { for (let k = 0; k < 8; k++) { const [cos, sin] = [Math.cos(k * EIGHTH), Math.sin(k * EIGHTH)]; disturb(x + cos * 30, y + sin * 30, cos * HAND, sin * HAND, 32, 1.6); } };
  /** A boat parts the water at its stern. */
  const wake = (boat, { x, y, way, speed }, gone) => {
    const { long } = boat; boat.since = (boat.since ?? 0) + gone * Math.min(2, speed / 10); if (boat.since < 0.34) return; boat.since = 0;
    const [cos, sin] = [Math.cos(way), Math.sin(way)], back = long / 2;
    for (const side of [-1, 1]) disturb(x - cos * back - sin * side * 11, y - sin * back + cos * side * 11, HULL * (cos * 0.5 - sin * side), HULL * (sin * 0.5 + cos * side), 26, 2.6);
  };

  /** Draws the water as it is `t` seconds in, `gone` seconds after the last time. Only the bars that changed are drawn again. */
  const draw = (t, gone = 0) => {
    // The colours change only with the theme, and then it is drawn with no time gone.
    const style = !gone || !last ? getComputedStyle(canvas) : null, colours = style && style.color + style.outlineColor, fresh = !!style && colours !== last;
    if (fresh) { last = colours; cut(pitch, ratio); pen.clearRect(0, 0, canvas.width, canvas.height); }
    // The current changes slowly, so it is worked out five times a second.
    const turned = !gone || Math.abs(t - asked) > 0.19;
    if (turned) { flood(t); for (const bar of bars) { bar.u = flowing(bar.tide, bar.shares, 0); bar.v = flowing(bar.tide, bar.shares, 1); } }
    for (const bar of bars) bar.light = bar.du = bar.dv = 0;
    for (const one of floats) {
      one.age += gone; if (one.age > one.life || (gone && !carry(one, gone))) born(one);
      const much = one.much * ease(Math.min(one.age, one.life - one.age) / 1.6); around(one.x, one.y, one.room, (bar, near) => { bar.light += near * much; });
    }
    stirred = stirred.filter((one) => (one.age += gone) < one.life && carry(one, gone));
    for (const { x, y, u, v, room, life, turn, age } of stirred) {
      const much = (1 - age / life) ** 2, long = Math.hypot(u, v) || 1;
      around(x, y, room, (bar, near, dx, dy) => { const bend = (turn * (u * dy - v * dx)) / long / room, [cos, sin] = [Math.cos(bend) * near * much, Math.sin(bend) * near * much]; bar.du += u * cos - v * sin; bar.dv += u * sin + v * cos; bar.light += near * much * 0.5; });
    }
    for (const cell of bars) {
      let { ink, bar, shade } = cell;
      if (turned || cell.du || cell.dv) {
        // Where disturbances lie over one another they do not add up to more than one hand.
        const most = Math.min(1, HAND / (Math.hypot(cell.du, cell.dv) || 1)), u = (cell.u + cell.du * most) * MORE, v = (cell.v + cell.dv * most) * MORE, speed = Math.sqrt(u * u + v * v);
        // Near a border between two steps a bar keeps what it has, so none flickers.
        while (ink + 1 < INKS.length && speed > INKS[ink + 1][0] * 1.05) ink++;
        while (ink && speed < INKS[ink][0] * 0.95) ink--;
        // Which of the four lies nearest: upright, rising, level, falling, an eighth of a turn apart. It turns by one at a time,
        // and at slack water it stays as it lay.
        const lies = Math.atan2(v, u) / EIGHTH + 2, off = bar < 0 ? 0 : ((((lies - bar + 2) % 4) + 4) % 4) - 2;
        if (bar < 0) bar = ((Math.round(lies) % 4) + 4) % 4; else if (Math.abs(off) > 0.62 && speed > 0.004 * MORE) bar = (bar + (off > 0 ? 1 : 3)) % 4;
      }
      const lit = (1 - Math.exp(-1.9 * cell.light)) * SHADES; if (Math.abs(lit - shade) > 0.7) shade = Math.round(lit);
      if (!fresh && ink === cell.ink && bar === cell.bar && shade === cell.shade) continue;
      cell.ink = ink; cell.bar = bar; cell.shade = shade;
      const x = Math.round(cell.x * ratio - size / 2), y = Math.round(cell.y * ratio - size / 2);
      pen.clearRect(x + 1, y + 1, size - 2, size - 2); pen.globalAlpha = cell.seen * (DIM + ((1 - DIM) * shade) / SHADES); pen.drawImage(stamps, bar * size + 1, ink * size + 1, size - 2, size - 2, x + 1, y + 1, size - 2, size - 2);
    }
    pen.globalAlpha = 1;
  };
  return { measure, draw, stir, ring, wake, carry, at };
}
