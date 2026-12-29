// A regatta on the open water. Three clicks or more in quick succession lay a course, and five Optimists race round it twice.
import { track } from './sail.mjs';
import { ease } from './page.mjs';

const hull = new Path2D('M9.5 0Q5 3.8 .5 3.8H-7L-5 0L-7 -3.8H.5Q5 -3.8 9.5 0Z');
const colours = ['#e54b34', '#008473', '#4162d6', '#b33392', '#df8600'];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function dinghy(p, boat, scale, bg) {
  const { x, y, angle, boom, k } = boat;
  p.save();
  p.translate(x, y);
  p.rotate(angle);
  p.scale(scale, scale * (1 - 0.13 * Math.abs(boom)));
  p.strokeStyle = bg;
  p.lineWidth = 3;
  p.stroke(hull);
  p.fillStyle = '#943071';
  p.fill(hull);
  p.fillStyle = '#fff7ed';
  p.fillRect(-4, -2.4, 9, 4.8);
  p.translate(3, 0);
  p.rotate(boom);
  p.beginPath();
  p.moveTo(2, 0);
  p.quadraticCurveTo(-5, Math.sign(boom) * 8, -14, 0);
  p.lineTo(-10, -Math.sign(boom) * 7);
  p.closePath();
  p.strokeStyle = bg;
  p.lineWidth = 1.7;
  p.stroke();
  p.fillStyle = colours[k];
  p.fill();
  p.strokeStyle = '#263951';
  p.lineWidth = 0.65;
  p.stroke();
  p.restore();
}

function regatta({ pen, page, sea, water, bg }) {
  const scale = page.unit < 1 ? 0.8 : 1;
  let marks = [],
    legs = [],
    pause = 0,
    course,
    fleet = [],
    retiring = [],
    elapsed = 0,
    finished = 0,
    winner;
  const leg = (a, b) => sea.way(a, b);
  function retire() {
    retiring.push({ fleet, marks, age: 0 });
    fleet = [];
    marks = [];
    legs = [];
    course = null;
  }
  function drop(x, y) {
    if (!sea.open(x, y)) return;
    if (course) retire();
    const mark = [x, y];
    if (marks.some((m) => apart(m, mark) < 18 * scale)) return;
    if (marks.length) {
      const next = leg(marks.at(-1), mark);
      if (!next || !leg(mark, marks[0])) return;
      legs.push(next);
    }
    marks.push(mark);
    pause = 0;
    water.ring(x, y);
  }
  function start() {
    legs.push(leg(marks.at(-1), marks[0]));
    // Round each mark on the outside of the turn. Leave the routed leg alone in narrow water.
    const points = [];
    legs.forEach((part, k) => {
      const prev = legs[(k + legs.length - 1) % legs.length],
        a = prev.way(prev.long),
        turn = wrap(part.way(0) - a);
      const r = Math.min(18 * scale, part.long * 0.38, prev.long * 0.38);
      const start = a - (Math.sign(turn || 1) * Math.PI) / 2;
      const arc = Array.from({ length: 13 }, (_, i) => [
        marks[k][0] + r * Math.cos(start + (turn * i) / 12),
        marks[k][1] + r * Math.sin(start + (turn * i) / 12),
      ]);
      const rounded = [prev.at(prev.long - r), ...arc, part.at(r)];
      if (rounded.every((p, i) => !i || sea.straight(rounded[i - 1], p))) points.push(...rounded);
      else {
        for (let i = prev.long - r; i < prev.long; i += 2) points.push(prev.at(i));
        for (let i = 0; i <= r; i += 2) points.push(part.at(i));
      }
      for (let i = r; i < part.long - r; i += 3) points.push(part.at(i));
    });
    points.push(points[0]);
    course = track(points);
    elapsed = finished = 0;
    const a = course.way(0);
    fleet = colours.map((_, k) => ({ k, x: marks[0][0], y: marks[0][1], angle: a, boom: 0.8, s: 0, luck: Math.random(), delay: k * 0.32 }));
  }
  /** A round racing mark, seen from above like the boats. */
  function buoy([x, y], age) {
    pen.save();
    pen.translate(x, y + Math.sin(age * 4 + x) * 0.8 - 8 * Math.exp(-age * 5) * Math.sin(age * 13));
    pen.scale(scale, scale);
    for (const [r, colour, dx = 0] of [[6, bg()], [4.6, '#c2410c'], [3.6, '#f97316'], [1.3, '#fff', -1]]) {
      pen.fillStyle = colour;
      pen.beginPath();
      pen.arc(dx, dx, r, 0, 2 * Math.PI);
      pen.fill();
    }
    pen.restore();
  }
  const avoid = (b, x, y, r) => {
    const dx = b.x - x,
      dy = b.y - y,
      d = Math.hypot(dx, dy) || 0.1;
    if (d < r) {
      b.x += dx * (r / d - 1);
      b.y += dy * (r / d - 1);
    }
  };
  function draw(dt) {
    pause += dt;
    if (!course && marks.length && pause > 1.5) marks.length >= 3 ? start() : retire();
    retiring = retiring.filter((old) => {
      old.age += dt;
      pen.save();
      pen.globalAlpha = 1 - ease(old.age / 1.2);
      for (const b of old.fleet) {
        const x = b.x + Math.cos(b.angle) * dt * 53,
          y = b.y + Math.sin(b.angle) * dt * 53;
        if (sea.open(x, y)) {
          b.x = x;
          b.y = y;
        }
        dinghy(pen, b, scale, bg());
      }
      for (const [x, y] of old.marks) buoy([x, y + old.age * 5], old.age + 2);
      pen.restore();
      return old.age < 1.2;
    });
    for (const m of marks) buoy(m, pause);
    if (!course) return;
    elapsed += dt;
    const L = course.long,
      base = Math.max(38, Math.min(138, L / 5.4)),
      at = (s) => course.at((s + L * 4) % L);
    if (finished) finished += dt;
    for (const b of fleet) {
      const { k, s } = b,
        age = elapsed - b.delay;
      if (age < 0) continue;
      const [ax, ay] = at(s - 7),
        [cx, cy] = at(s + 7),
        heading = Math.atan2(cy - ay, cx - ax);
      const flow = { x: b.x, y: b.y };
      water.carry(flow, 0.12);
      const along = (flow.x - b.x) * Math.cos(heading) + (flow.y - b.y) * Math.sin(heading);
      const gust = Math.sin(age * 1.8 + k * 2.3) + Math.cos(age * 3.5 + b.luck * 5);
      b.s += dt * Math.max(base * 0.6, base * (1.03 + 0.015 * k + 0.13 * gust + 0.09 * b.luck) + along);
      if (!finished && b.s >= L * 2) {
        finished = 0.001;
        winner = b;
        b.turn = Math.atan2(b.y - marks[0][1], b.x - marks[0][0]);
      }
      let [x, y] = at(b.s);
      const offset = scale * ((k - 2) * 8 + Math.sin(age * 2.6 + k) * 4);
      const tx = x - Math.sin(heading) * offset + (flow.x - b.x) * 0.75,
        ty = y + Math.cos(heading) * offset + (flow.y - b.y) * 0.75;
      const ox = b.x,
        oy = b.y;
      if (sea.open(tx, ty)) {
        x = tx;
        y = ty;
      }
      if (finished && b === winner) {
        const a = finished * 4.6,
          r = 16 * scale;
        x = marks[0][0] + Math.cos(a + b.turn) * r;
        y = marks[0][1] + Math.sin(a + b.turn) * r;
      }
      const mix = 1 - Math.exp(-dt * 18);
      b.x += (x - ox) * mix;
      b.y += (y - oy) * mix;
      for (const other of fleet) if (other !== b && other.delay < elapsed) avoid(b, other.x, other.y, 19 * scale);
      for (const m of marks) avoid(b, ...m, 13 * scale);
      if (!sea.open(b.x, b.y)) [b.x, b.y] = at(b.s);
      const travel = Math.hypot(b.x - ox, b.y - oy),
        limit = dt * base * 1.9;
      if (age > 0.12 && travel > limit) {
        const nx = ox + ((b.x - ox) * limit) / travel,
          ny = oy + ((b.y - oy) * limit) / travel;
        if (sea.open(nx, ny)) {
          b.x = nx;
          b.y = ny;
        }
      }
      const courseAngle = Math.atan2(b.y - oy, b.x - ox);
      b.angle += wrap(courseAngle - b.angle) * Math.min(1, dt * 12);
      const wind = Math.sin(b.angle + 0.65);
      if (Math.abs(wind) > 0.1) b.boom += (Math.sign(wind) * (0.55 + 0.55 * Math.abs(wind)) - b.boom) * Math.min(1, dt * 12);
      pen.save();
      pen.globalAlpha = ease(age / 0.22);
      dinghy(pen, b, scale, bg());
      pen.restore();
    }
    if (finished > 1.4) retire();
  }
  return { drop, draw, busy: () => marks.length + retiring.length > 0 };
}

/** Listens for the clicks that lay a course, and draws the race on a sheet of its own over the water. */
export function races(canvas, boat, water, calm, land, stones) {
  const layer = document.createElement('canvas'),
    pen = layer.getContext('2d'),
    dry = [new Path2D(land), new Path2D(stones)],
    bg = () => getComputedStyle(canvas).getPropertyValue('--bg-primary');
  let race, page, pressed;
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:absolute;pointer-events:none';
  canvas.after(layer);
  // Two taps in a row lay two marks and do not zoom the page. Scrolling and pinching stay as they are.
  canvas.closest('main').style.touchAction = 'manipulation';

  const measure = (looked) => {
    page = looked;
    const ratio = Math.min(devicePixelRatio, 2);
    layer.width = page.wide * ratio;
    layer.height = page.high * ratio;
    Object.assign(layer.style, { width: `${page.wide}px`, height: `${page.high}px`, top: `${canvas.offsetTop}px`, left: `${canvas.offsetLeft}px` });
    pen.scale(ratio, ratio);
    // The water is looked over again only when someone lays a course on it.
    race = null;
  };
  const draw = (gone) => {
    if (!race?.busy()) return;
    pen.clearRect(0, 0, page.wide, page.high);
    race.draw(gone);
    // Whatever is dry stays in front.
    pen.save();
    pen.globalCompositeOperation = 'destination-out';
    for (const [a, b, c, d] of page.rects) pen.fillRect(a - 2, b - 2, c - a + 4, d - b + 4);
    pen.translate(page.left, page.top);
    pen.scale(page.unit, page.unit);
    pen.lineWidth = 2 / page.unit;
    pen.fill(dry[0], 'evenodd');
    pen.stroke(dry[1]);
    pen.restore();
  };
  const stop = () => {
    pressed = null;
  };
  const at = (event) => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const wet = (event, x, y) =>
    page && !calm.matches && event.isPrimary && !event.button && !event.target.closest?.('a, button, summary, input, label') && page.clear(x, y) > 6 && page.water(x, y) > 0.06;
  addEventListener('pointercancel', stop, { passive: true });
  addEventListener('blur', stop);
  addEventListener('pointerdown', (event) => { const [x, y] = at(event); pressed = wet(event, x, y) ? [x, y] : null; }, { passive: true });
  addEventListener('pointerup', (event) => {
    const [x, y] = at(event), was = pressed;
    stop();
    if (!was || !wet(event, x, y) || Math.hypot(x - was[0], y - was[1]) > 8 || !getSelection().isCollapsed) return;
    race ??= regatta({ pen, page, sea: boat.sea(), water, bg });
    race.drop(x, y);
  }, { passive: true });
  calm.addEventListener('change', () => { if (page) measure(page); });
  return { measure, draw, busy: () => !!race?.busy() };
}
