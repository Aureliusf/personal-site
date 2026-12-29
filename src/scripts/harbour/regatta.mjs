// A regatta. Three buoys or more, dropped soon after one another, make a course, and five Optimists race round it twice.
import { chance, ease } from '../page.mjs';
import { track } from '../sail.mjs';
import { buoy, sails } from './kinds.mjs';

/** Seconds: after the last buoy the course is closed, or, with too few for a course, they are given up and drift away. */
const CLOSE = 2.5, GIVEN_UP = 6, GONE = 2.2;
const LAPS = 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function regatta({ fleet, water }) {
  let marks = [], legs = [], pause = 0, adrift = [], racers = [], won = 0, n = 0, hold = false;
  const show = (mark, gone) => {
    mark.age += gone; const bob = Math.sin(mark.age * 2.6 + mark.x) * 0.7 - 7 * Math.exp(-mark.age * 5) * Math.cos(mark.age * 13);
    mark.art.style.transform = `translate(${mark.x.toFixed(2)}px,${(mark.y + bob).toFixed(2)}px) scale(${fleet.size()})`; mark.art.style.opacity = (ease(mark.age / 0.12) * (mark.left === undefined ? 1 : ease(mark.left / GONE))).toFixed(3);
  };
  /** The race is over, or the buoys are given up: the boats sail off, and the buoys go with the tide. */
  const retire = () => { for (const mark of marks) { mark.left = GONE; adrift.push(mark); } for (const v of racers) { v.fade = true; v.race = null; v.route = null; } marks = []; legs = []; racers = []; won = 0; fleet.marks(marks); };

  /** Drops a buoy at a point, or beside it where ships pass. */
  const drop = (x, y) => {
    const sea = fleet.sea(), size = fleet.size(), course = racers.length ? [] : marks, room = 18 * size;
    const free = (px, py) => sea.open(px, py) && px > 30 && px < fleet.page().end - 30 && sea.land(px, py) > 12 * size && sea.lane(px, py) > 17 * size && course.every((m) => Math.hypot(m.x - px, m.y - py) >= room); let spot = null;
    if (sea.nearby(x, y, 12) && course.every((m) => Math.hypot(m.x - x, m.y - y) >= room)) for (let r = 0; r <= 36 && !spot; r += 3) for (let k = 0; k < (r ? 16 : 1); k++) { const p = [x + r * Math.cos(k * 0.3927), y + r * Math.sin(k * 0.3927)]; if (free(...p)) { spot = p; break; } }
    if (!spot) return false;
    let leg = null; if (course.length) { const last = course.at(-1), first = course[0]; leg = sea.way([last.x, last.y], spot); const back = leg && sea.way(spot, [first.x, first.y]); if (!back || fleet.narrow(leg) || fleet.narrow(back)) return false; }
    if (racers.length) retire(); if (leg) legs.push(leg);
    const mark = { x: spot[0], y: spot[1], long: 11 * size, wide: 11 * size, cos: 1, sin: 0, fixed: true, age: 0, art: buoy() }; fleet.layer.append(mark.art); marks.push(mark); fleet.marks(marks); pause = 0; water.ring(...spot); return true;
  };

  /** Closes the course and sends the five off. */
  const start = () => {
    // On a phone there is not water enough for a race and all the traffic.
    if (fleet.size() < 1) fleet.thin(2);
    const sea = fleet.sea(), size = fleet.size(), points = [], at = (m) => [m.x, m.y]; legs.push(sea.way(at(marks.at(-1)), at(marks[0])));
    // Each buoy is rounded on the outside of the turn, where the water allows it.
    legs.forEach((leg, k) => {
      const prev = legs[(k + legs.length - 1) % legs.length], a = prev.way(prev.long), bend = wrap(leg.way(0) - a), r = Math.min(18 * size, leg.long * 0.38, prev.long * 0.38), from = a - (Math.sign(bend || 1) * Math.PI) / 2;
      const arc = [prev.at(prev.long - r), ...Array.from({ length: 13 }, (_, i) => [marks[k].x + r * Math.cos(from + (bend * i) / 12), marks[k].y + r * Math.sin(from + (bend * i) / 12)]), leg.at(r)];
      if (arc.every((p, i) => !i || sea.straight(arc[i - 1], p))) points.push(...arc); else { for (let i = prev.long - r; i < prev.long; i += 2) points.push(prev.at(i)); for (let i = 0; i <= r; i += 2) points.push(leg.at(i)); }
      for (let i = r; i < leg.long - r; i += 3) points.push(leg.at(i));
    });
    const course = track([...points, points[0]]), { long } = course, pace = Math.max(38, Math.min(120, long / 5.4)); won = 0;
    // They come to the line one behind the other, a little to either side.
    racers = sails.map((colour, k) => {
      const s = (long * 4 - 8 - k * 15 * size) % long, [x, y] = course.at(s), way = course.way(s), luck = chance(++n, 31), lane = (k - 2) * 6 * size, v = fleet.add('racer', { x, y, way, route: course, f: s, run: -8 - k * 15 * size, race: true, pace, speed: pace * 0.5, boom: 0.8 });
      v.side = () => lane + Math.sin(v.age * 2.2 + k) * 3 * size; v.haste = () => pace * (1.05 + 0.02 * k + 0.09 * luck + 0.11 * (Math.sin(v.age * 1.8 + k * 2.3) + Math.cos(v.age * 3.1 + luck * 5)));
      v.art.style.setProperty('--rig', colour); v.rig = v.art.querySelector('.rig'); return v;
    });
  };

  const step = (gone) => {
    if (!hold) pause += gone;
    if (marks.length && !racers.length) { if (marks.length > 2 ? pause > CLOSE : pause > GIVEN_UP) { if (marks.length > 2) start(); else retire(); } }
    for (const v of racers) {
      // The sail swings over when the wind comes from the other side.
      const wind = Math.sin(v.way + 0.65); if (Math.abs(wind) > 0.1) v.boom += (Math.sign(wind) * (0.55 + 0.55 * Math.abs(wind)) - v.boom) * Math.min(1, gone * 10);
      const turned = Math.round((v.boom * 180) / Math.PI / 3) * 3; if (turned !== v.drawn) { v.drawn = turned; v.rig.setAttribute('transform', `translate(3 0) rotate(${turned}) scale(1 ${turned < 0 ? -1 : 1})`); }
      if (!won && v.run >= v.route.long * LAPS) { won = 1e-3; v.won = true; }
    }
    if (won && (won += gone) > 1.8) retire();
    for (const mark of marks) show(mark, gone);
    for (const mark of adrift) { mark.left -= gone; if (mark.left <= 0 || !water.carry(mark, gone * 0.6)) { mark.left = 0; mark.art.remove(); } else show(mark, gone); }
    adrift = adrift.filter((mark) => mark.left > 0);
  };
  return { drop, step, wait: (on) => { hold = on; }, busy: () => marks.length + adrift.length > 0, clear: () => { for (const mark of [...marks, ...adrift]) mark.art.remove(); racers.forEach(fleet.drop); fleet.marks([]); marks = []; legs = []; adrift = []; racers = []; won = 0; } };
}
