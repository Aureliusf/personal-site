// Runs the home page: works out the hour, wires the time control and drives the live scene.
// The renderer, the clouds and the coast load after the page has settled. If anything is missing, or the
// visitor prefers less motion, the pre-rendered still for the hour stays in place instead.
import { miamiClock, momentOf, moonPhase, sunAt } from './sun.mjs';
import { linear } from './palette';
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
}

input.addEventListener('input', () => choose(input.valueAsNumber));
button.addEventListener('click', () => {
  choose(null);
  input.focus();
});
form.addEventListener('submit', (event) => event.preventDefault());

// ---- The live scene ------------------------------------------------------------------------

let sky: Sky | null = null;
let quality = 1; // share of full resolution, lowered on slow machines
let page: number[] | null = null;
let last = 0;
// The still and the live scene start at the same moment of the race, so one fades into the other.
let time = innerWidth / innerHeight < 0.9 ? 0.5 : 4.2;
let slow = 0;
let frame = 0;

function resize() {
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
  const sun = place(shown);

  const goal = linear(getComputedStyle(root).getPropertyValue('--bg-primary').trim());
  page = page ? page.map((v, i) => v + (goal[i] - v) * (1 - Math.exp(-dt * 6))) : goal;
  const height = canvas.clientHeight;
  sky!.draw({ ...sun, time, scroll: scrollY / height, heroHeight: hero.offsetHeight / height, page, moonPhase: phase });
}
const phase = moonPhase(new Date());

function run() {
  cancelAnimationFrame(frame);
  last = 0;
  if (sky && !document.hidden && !still.matches) frame = requestAnimationFrame(tick);
}

async function start() {
  if (sky || still.matches || !('WebGL2RenderingContext' in window)) return;
  try {
    const [{ createSky }, ...pictures] = await Promise.all([
      import('./renderer'),
      ...['clouds', 'coast'].map((name) => fetch(`/sky/${name}.webp`).then((r) => r.blob()).then((b) => createImageBitmap(b))),
    ]);
    resize();
    const made = createSky(canvas, pictures[0], pictures[1]);
    pictures.forEach((p) => p.close());
    if (!made) return;
    sky = made;
    // Compile and draw once behind the still, then fade across.
    const before = performance.now();
    const sun = place(shown);
    page = linear(getComputedStyle(root).getPropertyValue('--bg-primary').trim());
    const height = canvas.clientHeight;
    made.draw({ ...sun, time, scroll: scrollY / height, heroHeight: hero.offsetHeight / height, page, moonPhase: phase });
    made.finish();
    // No graphics hardware: start small rather than stutter down to it.
    if (made.software() || performance.now() - before > 1500) {
      quality = 0.5;
      resize();
    }
    root.classList.add('sky-live');
    run();
  } catch (error) {
    console.warn('Keeping the still sky:', error);
  }
}

canvas.addEventListener('webglcontextlost', () => {
  cancelAnimationFrame(frame);
  root.classList.remove('sky-live');
  sky = null;
});
addEventListener('resize', () => sky && resize());
document.addEventListener('visibilitychange', run);
still.addEventListener('change', () => {
  root.classList.toggle('sky-live', !still.matches && !!sky);
  if (still.matches) cancelAnimationFrame(frame);
  else if (sky) run();
  else start();
});

// Once you go under, the control has done its job.
const fade = () => {
  form.inert = scrollY > hero.offsetHeight * 0.3;
};
addEventListener('scroll', fade, { passive: true });
fade();

form.hidden = false;
if (chosen !== null) input.value = String(chosen);
label();
place(shown);
setInterval(() => {
  label();
  if (!sky && chosen === null) place((shown = now()));
}, 5000);
if (document.readyState === 'complete') start();
else addEventListener('load', start, { once: true });
