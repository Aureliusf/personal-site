// Runs the home page: works out the hour, wires the time control and drives the live scene.
// The renderer, the clouds and the coast load after the page has settled, over a plain gradient of the hour.
// If they are slow or missing, or the browser cannot draw them, the pre-rendered still for the hour takes
// their place. A visitor who prefers less motion gets the same scene, drawn once for their window and hour.
import { miamiClock, momentOf, moonPhase, sunAt } from './sun.mjs';
import { linear } from './palette';
import type { Box } from './compose';
import type { Sky } from './renderer';

const root = document.documentElement;
const hero = document.getElementById('hero')!;
const canvas = document.getElementById('sky') as HTMLCanvasElement;
const form = document.getElementById('day') as HTMLFormElement;
const input = form.querySelector('input')!;
const output = form.querySelector('output')!;
const button = form.querySelector('button')!;
const dot = form.querySelector('circle')!;
const still = matchMedia('(prefers-reduced-motion: reduce)');

const { day, offset } = miamiClock(new Date());
const now = () => miamiClock(new Date()).minutes;
const heights = Array.from({ length: 289 }, (_, i) => sunAt(i * 5, day, offset).alt);
const sunrise = heights.findIndex((alt) => alt > 0) * 5;
const sunset = (288 - [...heights].reverse().findIndex((alt) => alt > 0)) * 5;

// ---- The time control ----------------------------------------------------------------------

let chosen: number | null = null;
try {
  const saved = sessionStorage.getItem('sky');
  if (saved !== null) chosen = Number(saved);
} catch {}
let shown = chosen ?? now();

const y = (alt: number) => (34 - 24 * Math.tanh(alt / 38)).toFixed(1);
form.querySelector('.path')!.setAttribute('d', `M${heights.map((alt, i) => `${i} ${y(alt)}`).join('L')}`);

const clock = (minutes: number) => {
  const m = Math.floor(minutes) % 1440;
  return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}`;
};

function label() {
  const minutes = chosen ?? now();
  const text = chosen === null ? `${clock(minutes)} in Miami` : clock(minutes);
  if (output.textContent !== text) {
    output.textContent = text;
    input.setAttribute('aria-valuetext', text);
  }
  if (chosen === null) input.value = String(Math.floor(minutes / 5) * 5);
  button.hidden = chosen === null;
}

/** Everything outside the canvas that depends on the hour. */
function place(minutes: number) {
  const { alt, rising } = sunAt(minutes, day, offset);
  dot.setAttribute('cx', String(minutes / 5));
  dot.setAttribute('cy', y(alt));
  const moment = momentOf(alt, rising);
  if (root.dataset.moment !== moment) {
    root.dataset.moment = moment;
  }
  return { alt, rising, day: (minutes - sunrise) / (sunset - sunrise) };
}

function choose(minutes: number | null) {
  chosen = minutes;
  try {
    if (minutes === null) sessionStorage.removeItem('sky');
    else sessionStorage.setItem('sky', String(minutes));
  } catch {}
  label();
  if (!sky) place((shown = chosen ?? now()));
  else if (still.matches) once();
}

input.addEventListener('input', () => choose(input.valueAsNumber));
button.addEventListener('click', () => {
  choose(null);
  input.focus();
});
// The browser only scrolls the range itself into view. The time under it has to show too.
const whole = form.parentElement!;
const reveal = () => form.querySelector(':focus-visible') && (whole.offsetHeight < innerHeight ? whole : form).scrollIntoView({ block: 'nearest' });
form.addEventListener('focusin', () => requestAnimationFrame(reveal));
form.addEventListener('input', reveal);
form.addEventListener('submit', (event) => event.preventDefault());

// ---- The live scene ------------------------------------------------------------------------

let sky: Sky | null = null;
let quality = 1; // share of full resolution, lowered on slow machines
let page: number[] | null = null;
let last = 0;
// The still and the live scene open on the same moment of the race.
let time = 0;
let slow = 0;
let frame = 0;

/** Where the links, the name and the role stand, in heights of the picture. The scene keeps clear of them. */
let words: Box[] = [];
function measure() {
  const h = canvas.clientHeight, range = document.createRange();
  words = [...hero.querySelectorAll('nav a, h1, .lead p')].map((el) => {
    range.selectNodeContents(el);
    const b = range.getBoundingClientRect();
    return { left: b.left / h, top: (b.top + scrollY) / h, right: b.right / h, bottom: (b.bottom + scrollY) / h };
  });
}

/** Draws one frame at the given hour. */
function draw(minutes: number) {
  const sun = place(minutes), height = canvas.clientHeight;
  sky!.draw({ ...sun, time, scroll: scrollY / height, heroHeight: hero.offsetHeight / height, page: page!, moonPhase: phase, words });
}

function resize() {
  measure();
  const ratio = Math.min(devicePixelRatio, 1.75) * quality;
  const limit = Math.min(1, Math.sqrt(2.2e6 / (canvas.clientWidth * canvas.clientHeight * ratio * ratio)));
  const w = Math.round(canvas.clientWidth * ratio * limit);
  const h = Math.round(canvas.clientHeight * ratio * limit);
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
}

function tick(stamp: number) {
  frame = requestAnimationFrame(tick);
  const under = scrollY > hero.offsetHeight;
  // Under water nothing moves fast, so half the frames will do.
  if (under && stamp - last < 30) return;
  const gap = last ? stamp - last : 16;
  last = stamp;
  const dt = Math.min(gap, 100) / 1000;
  time += dt;

  // Step the resolution down when frames keep arriving late.
  slow = Math.max(0, slow + (gap > (under ? 60 : 26) ? 1 : -0.5));
  if (slow > 24 && quality > 0.4) {
    quality *= 0.75;
    slow = 0;
    resize();
  }

  const target = chosen ?? now();
  shown += (target - shown) * (1 - Math.exp(-dt * 7));
  if (Math.abs(target - shown) < 0.02) shown = target;

  const goal = linear(getComputedStyle(root).getPropertyValue('--bg-primary').trim());
  page = page ? page.map((v, i) => v + (goal[i] - v) * (1 - Math.exp(-dt * 6))) : goal;
  draw(shown);
}
const phase = moonPhase(new Date());

function run() {
  cancelAnimationFrame(frame);
  last = 0;
  if (!sky || document.hidden) return;
  if (still.matches) once();
  else frame = requestAnimationFrame(tick);
}

/** For less motion: one picture, redrawn only when the hour, the window or the scroll position changes. */
function once() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (!sky) return;
    place((shown = chosen ?? now()));
    page = linear(getComputedStyle(root).getPropertyValue('--bg-primary').trim());
    draw(shown);
  });
}

async function start() {
  if (sky) return;
  try {
    const [{ createSky, openingTime }, ...pictures] = await Promise.all([
      import('./renderer'),
      ...['clouds', 'coast'].map((name) => fetch(`/sky/${name}.webp`).then((r) => r.blob()).then((b) => createImageBitmap(b))),
    ]);
    time = openingTime(innerWidth / innerHeight);
    resize();
    const made = createSky(canvas, pictures[0], pictures[1]);
    pictures.forEach((p) => p.close());
    if (!made) throw new Error('no WebGL');
    sky = made;
    // Compile and draw once out of sight, then fade in.
    const before = performance.now();
    place(shown);
    page = linear(getComputedStyle(root).getPropertyValue('--bg-primary').trim());
    draw(shown);
    made.finish();
    // No graphics hardware: start small rather than stutter down to it.
    if (made.software() || performance.now() - before > 1500) {
      quality = 0.5;
      resize();
    }
    if (!root.classList.contains('sky-wait')) {
      // The still is up by now. It leaves before the scene comes.
      root.classList.add('sky-late');
      await new Promise((done) => setTimeout(done, still.matches ? 0 : 400));
      if (!sky) return;
    }
    root.classList.add('sky-live');
    run();
  } catch (error) {
    console.warn('Keeping the still sky:', error);
    sky = null;
    root.classList.remove('sky-wait', 'sky-late');
  }
}

canvas.addEventListener('webglcontextlost', () => {
  cancelAnimationFrame(frame);
  root.classList.remove('sky-live', 'sky-late', 'sky-wait');
  sky = null;
});
// Also when a late font or a larger text size moves the words without moving the window.
new ResizeObserver(() => {
  if (!sky) return;
  resize();
  if (still.matches) once();
}).observe(document.getElementById('lead')!);
addEventListener('resize', () => {
  if (!sky) return;
  resize();
  if (still.matches) once();
});
addEventListener('scroll', () => sky && still.matches && once(), { passive: true });
document.addEventListener('visibilitychange', run);
still.addEventListener('change', () => {
  if (sky) run();
});

form.hidden = false;
if (chosen !== null) input.value = String(chosen);
label();
place(shown);
setInterval(() => {
  label();
  if (chosen !== null) return;
  if (!sky) place((shown = now()));
  else if (still.matches) once();
}, 5000);
// Ask first, so a browser without WebGL shows its picture at once and downloads nothing it cannot use.
const probe = document.createElement('canvas').getContext('webgl2');
probe?.getExtension('WEBGL_lose_context')?.loseContext();
if (!probe) root.classList.remove('sky-wait');
else if (document.readyState === 'complete') start();
else addEventListener('load', start, { once: true });
