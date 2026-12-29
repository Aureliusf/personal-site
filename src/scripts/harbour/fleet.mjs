// Everything that sails, and the rules it sails by. Ships run along two lanes, in on one side and out on the other, and hold
// their course. Whatever is smaller steers for a point ahead on its way, is carried by the current, and goes round ships, buoys
// and anyone larger. The sailing boat that lives here comes in from the sea, lies at the first port a while and goes out again.
import { chance, ease } from '../page.mjs';
import { level, track } from '../sail.mjs';
import { draw, kinds } from './kinds.mjs';
import { chart } from './sea.mjs';

const near = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Seconds the sailing boat stays at the port, and out of sight at sea. */
const PORT = 24, AWAY = 5;
/** How much of the current a hull takes. */
const DRIFT = 0.035;

/** How far apart two hulls are, and the way from the second to the first. Both are taken as lines with a width. */
function between(a, b) {
  const ends = (v) => { const l = Math.max(0, v.long / 2 - v.wide / 2); return [[v.x - v.cos * l, v.y - v.sin * l], [v.x + v.cos * l, v.y + v.sin * l]]; };
  const [p, q] = [ends(a), ends(b)]; let best = Infinity, dx = 0, dy = 0;
  const point = ([x, y], [[ax, ay], [bx, by]], sign) => { const ux = bx - ax, uy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1))), ex = x - ax - ux * t, ey = y - ay - uy * t, d = Math.hypot(ex, ey); if (d < best) { best = d; dx = ex * sign; dy = ey * sign; } };
  for (const one of p) point(one, q, 1); for (const one of q) point(one, p, -1);
  // Lines that cross have no way out of their own.
  const side = ([ax, ay], [bx, by], [x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  if (side(p[0], p[1], q[0]) * side(p[0], p[1], q[1]) < 0 && side(q[0], q[1], p[0]) * side(q[0], q[1], p[1]) < 0) { best = 0; dx = a.x - b.x; dy = a.y - b.y; }
  if (Math.hypot(dx, dy) < 0.01) { dx = -b.sin; dy = b.cos; }
  const n = Math.hypot(dx, dy); return [best - a.wide / 2 - b.wide / 2, dx / n, dy / n];
}
/** Whether a line goes through a box round zero, `A` by `C` each way. */
const through = ([ax, ay], [bx, by], A, C) => {
  let from = 0, to = 1;
  for (const [p, d, most] of [[ax, bx - ax, A], [ay, by - ay, C]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p) >= most) return false; continue; } const [s, t] = [(-most - p) / d, (most - p) / d]; from = Math.max(from, Math.min(s, t)); to = Math.min(to, Math.max(s, t)); }
  return from < to;
};
const CORNERS = [[1, 1], [1, -1], [-1, -1], [-1, 1]];

/** `pin` is where on its lane the sailing boat starts. */
export function fleet({ water, film, canvas, sheet, lanes, pin, turns, land, stones }) {
  const layer = document.createElement('span'); layer.className = 'fleet'; sheet.append(layer);
  let page, sea = null, work = null, size = 1, boats = [], marks = [], many = 0, home, away;
  /** The two lanes of the ships, and the part of them, from one `x` to another, where there is no room to pass. */
  let ways = [], strait = null;

  const lay = () => {
    const { unit, left, top, end } = page, box = canvas.getBoundingClientRect(), from = sheet.getBoundingClientRect();
    layer.style.translate = `${box.left - from.left}px ${box.top - from.top}px`;
    // The bends as they stand on the page now, from the level of the water down.
    const bends = [turns[0], turns.at(-1)].map((bend) => { const at = bend.getScreenCTM(), long = bend.getTotalLength(); return Array.from({ length: 41 }, (_, i) => { const p = bend.getPointAtLength(long * (1 - i / 40)).matrixTransform(at); return [p.x - box.left, p.y - box.top]; }); });
    const line = (height, bend, far) => { const last = (bend[0][0] - left) / unit, points = []; for (let x = (end + far - left) / unit; x > last; x -= 4) points.push([left + x * unit, top + unit * height(x, last)]); return [...points, ...bend]; };
    return { unit, box, bends, line };
  };
  const measure = (looked) => {
    const was = page; film.jump(); page = looked; sea = strait = null; work = sound(); ways = []; size = page.unit < 0.9 ? 0.72 : 1;
    const { unit, left, top } = page, { box, bends, line } = lay(), bend = bends.at(-1), [bx, by] = bend.at(-1);
    // Down the margin to the port: the nearest strand that goes on from where the last bend ends.
    const strands = [...document.querySelectorAll('.strand svg path')].map((one) => { const m = one.getScreenCTM(), n = one.getTotalLength(), at = (part) => { const p = one.getPointAtLength(n * part).matrixTransform(m); return [p.x - box.left, p.y - box.top]; }; return { at, from: at(0), to: at(1) }; });
    const next = strands.filter(({ from, to }) => Math.abs(from[0] - bx) < 4 && to[1] > by).sort((a, b) => a.from[1] - b.from[1])[0], strand = next ? Array.from({ length: 21 }, (_, i) => next.at(i / 20)).filter(([, y]) => y > by) : [];
    // In by the first lane, and across to the last over the quiet water west of the cut. Out by the last all the way.
    const across = (x, last) => { const over = ease((-50 - x) / Math.min(150, -70 - Math.max(last, -230))); return level(lanes[0], x) * (1 - over) + level(lanes[1], x) * over; };
    const cut = (points) => { const whole = track([...points, ...strand]), long = Math.max(1, whole.long - (strand.length ? 13 : 0)); return Array.from({ length: Math.ceil(long / 3) }, (_, i) => whole.at(i * 3)); };
    home = track(cut(line(across, bend, 20))); away = track(cut(line((x) => level(lanes[1], x), bend, 20)).reverse());
    if (!was) return void live();
    for (const v of boats) {
      v.x = left + ((v.x - was.left) / was.unit) * unit; v.y = top + ((v.y - was.top) / was.unit) * unit; fit(v);
      if (v.leg) { v.route = v.leg === 'out' ? away : home; v.f = v.leg === 'port' ? home.long : v.route.nearest(v.x, v.y); [v.x, v.y] = v.route.at(v.f); }
      else if (v.ship) { seek(); v.f = ways[+v.out].nearest(v.x, v.y); } else v.route = null;
    }
  };
  /** The water as it is on this page, worked out when something first asks for it. */
  const seek = () => { while (!sea) work.next(); return sea; };
  const sound = function* () {
    const found = yield* chart(page, land, stones), { bends, line } = lay();
    const lines = [[lanes[0], bends[0], -4.5], [lanes[1], bends.at(-1), 4]].map(([lane, bend, off], k) => {
      // A little further apart than the lanes are drawn, so that two ships can pass, and off the shore where the cut is narrow.
      const points = line((x, last) => level(lane, x) + off * ease((x - last) / 60), bend, 50);
      for (let round = 0; round < 10; round++) for (let i = 1; i < points.length - bend.length; i++) {
        const p = points[i], [a, b] = [points[i - 1], points[i + 1]], lack = 11 * size - found.land(...p); if (lack > 0) { const [dx, dy] = found.off(...p); p[0] += dx * lack * 0.5; p[1] += dy * lack * 0.5; }
        p[0] = p[0] * 0.5 + (a[0] + b[0]) * 0.25; p[1] = p[1] * 0.5 + (a[1] + b[1]) * 0.25;
      }
      return track(k ? points.reverse() : points);
    });
    yield; found.allow(lines); yield; ways = lines;
    // On a phone the cut is as wide as one ship, so it takes traffic one way at a time.
    strait = null; const last = bends[1][0][0]; for (let s = 0; s < ways[0].long; s += 4) { const [x, y] = ways[0].at(s); if (x < last + 60 || x > page.end) continue; const [a, b] = ways[1].at(ways[1].nearest(x, y)); if (Math.hypot(a - x, b - y) < 15 * size) strait = strait ? { ...strait, from: x } : { from: x, to: x, way: 0 }; }
    sea = found;
  };
  const inside = (v, more = 0) => strait && v.x + v.long / 2 + more > strait.from && v.x - v.long / 2 - more < strait.to && sea.lane(v.x, v.y) < 16;
  /** Whether a boat has to wait before the strait, as others are coming through it. The first one in says which way it goes. */
  const waits = (v) => {
    if (!strait || !inside(v, 16) || inside(v)) return false; const east = v.cos > 0 ? 1 : -1; if ((strait.from + strait.to) / 2 > v.x !== east > 0) return false;
    if (!boats.some((o) => o !== v && inside(o) && o.leg !== 'port' && o.leg !== 'away')) strait.way = 0; if (strait.way && strait.way !== east) return true; strait.way = east; return false;
  };
  const fit = (v) => { const kind = kinds[v.kind]; v.size = v.kind === 'sail' && size < 1 ? 0.8 : size; v.long = kind.long * v.size; v.wide = kind.wide * v.size; };

  const add = (kind, more) => {
    const v = { ...kinds[kind], kind, art: draw(kind), way: 0, f: 0, age: 0, seen: 0, speed: 0, rest: 0, route: null, ...more }; fit(v); v.pace *= page.unit ** 0.5;
    turn(v, v.way); layer.append(v.art); boats.push(v); return v;
  };
  const turn = (v, way) => { v.way = way; v.cos = Math.cos(way); v.sin = Math.sin(way); };
  const live = () => { const { unit, left, top } = page, f = home.nearest(left + pin * unit, top + unit * level(lanes[0], pin)), [x, y] = home.at(f); add('sail', { x, y, way: home.way(f), route: home, f, leg: 'in', seen: 1 }); };
  const crowd = () => boats.filter((v) => !v.leg && !v.race);
  const taken = (x, y, room) => boats.some((v) => Math.hypot(v.x - x, v.y - y) < v.long / 2 + room) || marks.some((m) => Math.hypot(m.x - x, m.y - y) < room + 6);

  /** A boat of a kind at a point of the page, if there is room for it. A ship comes up in the nearest lane, already under way,
   * unless it would be out of sight again at once. */
  const launch = (kind, x, y) => {
    const spot = seek().nearby(x, y, 20); if (!spot) return;
    if (!kinds[kind].ship) {
      // The nearest free water round about.
      for (let k = 0, [px, py] = spot; k < 60; k++) { if (!taken(px, py, kinds[kind].long / 2 + 3)) return add(kind, { x: px, y: py, way: chance(++many, 6) * 6.28 }); const r = 10 + k * 1.6, a = k * 2.4; [px, py] = sea.nearby(spot[0] + r * Math.cos(a), spot[1] + r * Math.sin(a), 4) ?? [px, py]; }
      return;
    }
    const out = ways[1].nearest(x, y), into = ways[0].nearest(x, y), far = (way, s) => { const [a, b] = way.at(s); return Math.hypot(a - x, b - y); }, k = +(far(ways[1], out) < far(ways[0], into) && ways[1].long - out > 200), way = ways[k], s = k ? out : into; if (far(way, s) > 90) return;
    for (const off of [0, 30, -30, 60, -60, 90, -90]) {
      const f = s + off, long = (kinds[kind].long * size) / 2; if (f < long + (k ? 120 : 60) || f > way.long - long - (k ? 60 : 120)) continue;
      const free = [-0.8, -0.3, 0.3, 0.8].every((part) => { const [a, b] = way.at(f + part * long); return !boats.some((v) => Math.hypot(v.x - a, v.y - b) < v.long / 2 + (v.ship ? 4 : 14) && (!v.ship || +v.out === k)); });
      const [a, b] = way.at(f); if (free && !(strait && a + long > strait.from - 6 && a - long < strait.to + 6 && boats.some((v) => inside(v) && v.cos > 0 !== !!k))) return add(kind, { x: a, y: b, f, out: !!k, way: way.way(f) });
    }
  };
  const drop = (v) => { film.cut(v); boats = boats.filter((one) => one !== v); };
  /** Sends the oldest away, once there are more than `most`: they make for the open sea. Ships do so anyway. */
  const thin = (most) => {
    const staying = crowd().filter((v) => !v.leaving && !v.fade); for (const v of staying.slice(0, Math.max(0, staying.length - most))) leave(v);
    const all = crowd().filter((v) => !v.fade); for (const v of all.slice(0, Math.max(0, all.length - most - 3))) v.fade = true;
  };
  const leave = (v) => { v.leaving = true; if (v.ship) return; v.pace *= 1.3; v.route = null; };

  /** Somewhere to go, for a boat that is out for its own pleasure: clear of the lanes, and far from where the others are going. */
  const plan = (v) => {
    const from = sea.nearby(v.x, v.y, 30); v.f = 0; v.route = null; v.rest = 1; if (!from) return;
    if (v.leaving) { const way = ways[1], s = way.nearest(v.x, v.y), join = sea.way(from, way.at(Math.min(way.long - 60, s + 40))); if (join) { const points = []; for (let f = 0; f < join.long; f += 6) points.push(join.at(f)); for (let f = Math.min(way.long - 60, s + 40); f < way.long; f += 6) points.push(way.at(f)); v.route = track(points); } else v.fade = true; return; }
    let best = null, most = -1;
    for (let k = 0; k < 16; k++) {
      const n = ++many, x = 30 + chance(n, 2) * (page.end - 110), y = 20 + chance(n, 4) * (page.high - 40), far = Math.hypot(x - v.x, y - v.y);
      if (far < 60 || far > 420 || !sea.open(x, y) || sea.lane(x, y) < 26 * size || page.water(x, y) < 0.3 || taken(x, y, 16)) continue;
      const alone = Math.min(200, ...boats.filter((o) => o !== v).map((o) => Math.hypot((o.goal?.[0] ?? o.x) - x, (o.goal?.[1] ?? o.y) - y))); if (alone > most) { most = alone; best = [x, y]; }
    }
    v.goal = best; if (best) v.route = sea.way(from, best) ?? null;
  };

  /** Where to steer so as to pass by a ship or a buoy that lies between a boat and `to`: round the nearer end, by its corners. */
  const round = (v, o, to) => {
    const inn = ([x, y]) => [(x - o.x) * o.cos + (y - o.y) * o.sin, -(x - o.x) * o.sin + (y - o.y) * o.cos], A = o.long / 2 + v.wide / 2 + 7, C = o.wide / 2 + v.wide / 2 + 5, p = inn([v.x, v.y]), t = inn(to);
    if (!through(p, t, A - 1, C - 1)) return;
    const back = ([a, c]) => [o.x + a * o.cos - c * o.sin, o.y + a * o.sin + c * o.cos], long = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), corner = CORNERS.map(([a, c]) => [a * A, c * C]), fine = corner.map((one) => sea.open(...back(one)) && !through(p, one, A - 1, C - 1)); let best = null, least = Infinity;
    // Across the bow it is a longer way than it looks, as the ship moves too.
    const bow = (k) => (o.ship && CORNERS[k][0] > 0 ? 16 : 0);
    for (let k = 0; k < 4; k++) if (fine[k] && long(p, corner[k]) > 5) {
      if (!through(corner[k], t, A - 1, C - 1)) { const much = long(p, corner[k]) + long(corner[k], t) + bow(k); if (much < least) { least = much; best = k; } }
      for (const j of [(k + 1) % 4, (k + 3) % 4]) if (!through(corner[j], t, A - 1, C - 1) && sea.open(...back(corner[j]))) { const much = long(p, corner[k]) + long(corner[k], corner[j]) + long(corner[j], t) + bow(k) + bow(j); if (much < least) { least = much; best = k; } }
    }
    return best === null ? undefined : back(corner[best]);
  };
  /** Whether `v` has to keep clear of `o`. */
  const yields = (v, o) => o.fixed || (o.ship ? !v.ship : !v.ship && (v.race ? !o.race || v.age < o.age : o.race ? false : v.long < o.long || (v.long === o.long && v.age < o.age)));

  /** A ship: along its lane, and slower behind another. */
  const cruise = (v, gone) => {
    const way = ways[+v.out]; let slow = waits(v) ? 0 : 1;
    for (const o of boats) if (o !== v) {
      const a = (o.x - v.x) * v.cos + (o.y - v.y) * v.sin, c = Math.abs((o.y - v.y) * v.cos - (o.x - v.x) * v.sin); if (a < 0) continue;
      const gap = a - v.long / 2 - (o.ship ? o.long / 2 : o.wide / 2); if (o.ship ? +o.out === +v.out && gap < 40 : gap < 7 && c < v.wide / 2 + o.wide / 2) slow = Math.min(slow, o.ship ? Math.max(0, (gap - 8) / 32) : 0.25);
    }
    const set = water.at(v.x, v.y) ?? [0, 0]; v.speed += (v.pace * slow - v.speed) * Math.min(1, gone * 0.9);
    v.f += Math.max(0, v.speed + (set[0] * v.cos + set[1] * v.sin) * DRIFT * Math.min(1, slow * 2)) * gone; [v.x, v.y] = way.at(v.f);
    // It lies between two points of its lane, so a long one turns as a long one does.
    const [[ax, ay], [bx, by]] = [way.at(Math.max(0, v.f - v.long * 0.32)), way.at(Math.min(way.long, v.f + v.long * 0.32))]; turn(v, Math.atan2(by - ay, bx - ax));
    if (v.f > way.long - 2) v.done = true;
  };
  /** Anything smaller. */
  const steer = (v, gone) => {
    let to = v.way, want = 0; const loop = v.race;
    if (v.leg === 'port' || v.leg === 'away') { if ((v.rest -= gone) <= 0) { const out = v.leg === 'port'; v.leg = out ? 'out' : 'in'; v.route = out ? away : home; v.f = 0; if (!out) { [v.x, v.y] = home.at(0); turn(v, home.way(0)); } } }
    else if (!v.route && !v.fade) { v.rest -= gone; if (v.rest <= 0) plan(v); }
    if (v.route && v.leg !== 'port' && v.leg !== 'away') {
      const { long } = v.route, at = (s) => v.route.at(loop ? (s + long) % long : Math.min(long, s));
      // The nearest point of its way, a little back or ahead of the last, as the current may have the better of it.
      let least = Infinity, f = v.f; for (let s = loop ? 0 : Math.max(-24, -v.f); s <= (loop ? 44 : 24); s += 3) { const [x, y] = at(v.f + s), d = Math.hypot(x - v.x, y - v.y); if (d < least) { least = d; f = v.f + s; } }
      if (loop) v.run += f - v.f; v.f = loop ? f % long : Math.min(long, f);
      const ahead = (s) => { const [x, y] = at(v.f + s); if (!loop) return [x, y]; const [a, b] = at(v.f + s + 6), n = Math.hypot(a - x, b - y) || 1, off = v.side(), p = [x - ((b - y) / n) * off, y + ((a - x) / n) * off]; return sea.open(...p) ? p : [x, y]; };
      let goal = ahead(loop ? 20 : 12 + v.long * 0.45), blocked = null; const seen = ahead(loop ? 78 : 64);
      for (const o of [...boats, ...marks]) {
        if (o === v || !(o.ship || o.fixed || (loop && !o.race)) || !yields(v, o) || (loop && o.fixed)) continue;
        const d = Math.hypot(o.x - v.x, o.y - v.y); if (d > 90 + o.long / 2 || (blocked && d > blocked)) continue; const by = round(v, o, seen) ?? round(v, o, goal); if (by) { goal = by; blocked = d; }
      }
      to = Math.atan2(goal[1] - v.y, goal[0] - v.x); want = loop ? v.haste() : v.pace; if (v.leg === 'in') want *= Math.min(1, 0.15 + (long - v.f) / 40);
      if (!loop && !v.leg && least > 60) v.route = null;
      else if (!loop && v.f > long - (v.leg ? 1.5 : 6)) {
        if (v.leg === 'in') { v.leg = 'port'; v.rest = PORT; } else if (v.leg === 'out') { v.leg = 'away'; v.rest = AWAY; } else if (v.leaving) v.done = true; else { v.route = null; v.rest = 0.4 + chance(++many, 9) * 2.5; }
      }
    }
    if (v.won) { to = v.way + 1.4; want = 70 * size; }
    if (v.fade) want = Math.max(want, v.speed * 0.9);
    // A smaller one slows for a larger one ahead, turns aside from it, and gets out of the way of a ship coming up behind.
    let slow = waits(v) ? 0 : 1;
    if (v.leg !== 'port') for (const o of boats) if (o !== v && yields(v, o)) {
      const reach = v.long / 2 + o.long / 2 + 50; if (Math.abs(o.x - v.x) > reach || Math.abs(o.y - v.y) > reach) continue;
      if (o.ship) { const a = (v.x - o.x) * o.cos + (v.y - o.y) * o.sin, c = (v.y - o.y) * o.cos - (v.x - o.x) * o.sin; if (!loop && a > 0 && a < o.long / 2 + 46 && Math.abs(c) < o.wide / 2 + v.wide / 2 + 4) { to = o.way + (c >= 0 ? 0.9 : -0.9); want = Math.max(want, v.pace); continue; } }
      const room = loop && o.race ? 7 : 22, [gap, dx, dy] = between(v, o); if (gap > room) continue;
      const close = 1 - Math.max(0, gap) / room; if (-(dx * v.cos + dy * v.sin) > 0.55) slow = Math.min(slow, 1 - close * (loop ? 0.45 : 0.75)); to += near(Math.atan2(dy, dx) - to) * close * (loop ? 0.25 : 0.6);
    }
    const off = near(to - v.way), most = v.turn * gone * (0.4 + 0.6 * Math.min(1, v.speed / (v.pace || 1) + 0.3)); turn(v, v.way + Math.min(most, Math.max(-most, off)));
    v.speed += (want * slow * Math.max(0.15, Math.cos(Math.min(1.45, Math.abs(off)))) - v.speed) * Math.min(1, gone * (loop ? 5 : 1.8));
    if (v.leg === 'port' || v.leg === 'away') return;
    const set = water.at(v.x, v.y) ?? [0, 0], much = v.leg ? 0 : DRIFT; v.x += (v.cos * v.speed + set[0] * much) * gone; v.y += (v.sin * v.speed + set[1] * much) * gone;
  };

  /** Keeps a small hull off the land and off the words, at both its ends too. */
  const ashore = (v) => {
    if (v.ship || v.leg) return; v.x = Math.max(v.x, 14);
    for (const k of [0, 0.3, -0.3, 0.5, -0.5]) {
      const x = v.x + v.cos * v.long * k, y = v.y + v.sin * v.long * k, lack = v.wide / 2 + 2 - sea.land(x, y), over = v.wide / 2 + 3 - sea.words(x, y);
      if (lack > 0) { const [dx, dy] = sea.off(x, y); v.x += dx * lack; v.y += dy * lack; } if (over > 0) { const [dx, dy] = sea.aside(x, y); v.x += dx * over * 0.4; v.y += dy * over * 0.4; }
    }
  };
  /** Whatever is still too close is moved apart: the lighter more than the heavier, and a ship or a buoy not at all. */
  const part = (gone) => {
    const all = [...boats.filter((v) => v.leg !== 'port' && v.leg !== 'away'), ...marks], firm = (v) => v.ship || v.fixed;
    for (let round = 0; round < 10; round++) {
      let calm = true;
      for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) {
        const [a, b] = [all[i], all[j]]; if ((firm(a) && firm(b)) || Math.hypot(a.x - b.x, a.y - b.y) > (a.long + b.long) / 2 + 6) continue;
        let [gap, dx, dy] = between(a, b); const lack = 2.4 - gap; if (lack <= 0) continue; calm = false;
        // Before the bow of a ship the way out is to the side.
        for (const [ship, sign] of [[b, 1], [a, -1]]) if (ship.ship) { const other = ship === a ? b : a, c = (other.y - ship.y) * ship.cos - (other.x - ship.x) * ship.sin, on = c >= 0 ? 1 : -1; dx = (dx - ship.sin * on * sign) / 1.6; dy = (dy + ship.cos * on * sign) / 1.6; }
        const share = firm(a) ? 0 : firm(b) ? 1 : b.long ** 2 / (a.long ** 2 + b.long ** 2); a.x += dx * lack * share; a.y += dy * lack * share; b.x -= dx * lack * (1 - share); b.y -= dy * lack * (1 - share);
      }
      if (calm && round) return; for (const v of boats) ashore(v);
    }
    // Hemmed in on every side, the smaller of two slips away.
    for (const v of all) if (!v.ship && !v.fixed && !v.leg && !v.race) {
      if (!all.some((o) => o !== v && yields(v, o) && Math.hypot(o.x - v.x, o.y - v.y) < (o.long + v.long) / 2 && between(v, o)[0] < 0)) v.pressed = 0; else if ((v.pressed = (v.pressed ?? 0) + gone) > 0.3) v.fade = true;
    }
  };

  /** What a boat looks like now, a moment after the last time. */
  const frame = (v, gone) => {
    v.seen = v.fade ? v.seen - gone / 1.2 : Math.min(1, v.seen + gone / 0.45); v.shown = (v.shown ?? v.way) + near(v.way - (v.shown ?? v.way));
    const shown = ease(v.seen), grown = v.size * (0.5 + 0.5 * shown); let edge = ease((page.end - 5 - v.x) / Math.min(100, page.end * 0.1)); if (v.ship) edge *= ease((v.out ? v.f : ways[0].long - v.f) / 110); if (v.leg === 'away') edge = 0;
    return { move: `translate(${v.x.toFixed(2)}px,${v.y.toFixed(2)}px) rotate(${((v.shown * 180) / Math.PI).toFixed(1)}deg) scale(${grown.toFixed(3)})`, seen: (edge * shown).toFixed(3), rig: v.race || v.rig ? `translate(3px,0) rotate(${((v.boom * 180) / Math.PI).toFixed(1)}deg) scale(1,${v.boom < 0 ? -1 : 1})` : '', wake: v.seen > 0.6 && v.leg !== 'away' && !v.race, x: v.x, y: v.y, way: v.way, speed: v.speed };
  };
  /** Moves everything on by `gone` seconds. */
  const step = (gone) => {
    const company = boats.length > 1 || marks.length > 0; if (company) seek();
    for (const v of boats) { v.age += gone; if (v.ship) cruise(v, gone); else steer(v, gone); if (v.age > 150 && !v.leg && !v.leaving && !v.race) leave(v); }
    if (company) part(gone);
    for (const v of [...boats]) {
      film.shoot(v, () => frame(v, gone)); if (v.done || v.seen <= 0) { film.end(v); boats = boats.filter((one) => one !== v); }
    }
  };
  /** The wakes, where the boats are on the screen now. */
  const trail = (gone) => { for (const v of boats) if (v.frames?.[0].wake) water.wake(v, v.frames[0], gone); };
  return {
    /** Whether a way goes through the strait. */
    narrow: (way) => { if (seek() && strait) for (let s = 0; s < way.long; s += 6) { const [x, y] = way.at(s); if (x > strait.from && x < strait.to && sea.lane(x, y) < 16) return true; } return false; },
    /** Whether there is a map of the water, or no need of one yet. */
    ready: () => !!sea || (boats.length < 2 && !marks.length), prepare: () => work,
    measure, step, trail, launch, add, drop, thin, sea: seek, layer,
    boats: () => boats, marks: (all) => { marks = all; }, page: () => page, size: () => size,
    clear: () => { film.clear(); layer.replaceChildren(); boats = []; marks = []; page = null; },
  };
}
