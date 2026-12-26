// Runs the home page's live scene: measures where the page's text and clearings are, and draws the sky, the clouds or
// the coast behind them as it scrolls. The renderer and its pictures load after the page has settled, over a plain
// gradient of the hour. If they are slow or missing, or the browser cannot draw them, pre-rendered stills take their
// place. A visitor who prefers less motion gets the same scene, painted once and fixed to the page.
import { hour, lead, place } from './day';
import { linear } from './palette';
import { moonPhase } from './sun.mjs';
import type { Box, Place } from './compose';
import type { Sky } from './renderer';

const root = document.documentElement;
const hero = document.getElementById('hero')!;
const coast = document.getElementById('coast')!;
const canvas = document.getElementById('sky') as HTMLCanvasElement;
const still = matchMedia('(prefers-reduced-motion: reduce)');

/** Luminance the cloud behind text stays above by day and below by night. global.css picks its inks by the same numbers. */
const BAND: Record<string, [number, number]> = { light: [0.47, 0.97], dark: [0, 0.052] };

let sky: Sky | null = null;
let quality = 1; // share of full resolution, lowered on slow machines
let page: number[] | null = null;
let last = 0;
// The stills and the live scene open on the same moment of the race.
let time = 0;
let slow = 0;
let frame = 0;
let shown = hour();

// ---- Where things stand ---------------------------------------------------------------------

/** All in screens. Boxes run down from the top of the page, words from the top of the scene at rest. */
let map = { heroEnd: 1, coastFrom: 9, coastEnd: 10, foot: 0, top: [] as Box[], end: [] as Box[], text: [] as Box[], gaps: [] as Box[] };

function measure() {
  const h = canvas.clientHeight, range = document.createRange(), up = scrollY;
  const box = (el: Element, tight = false): Box => {
    if (tight) range.selectNodeContents(el);
    const b = (tight ? range : el).getBoundingClientRect();
    return { left: b.left / h, top: (b.top + up) / h, right: b.right / h, bottom: (b.bottom + up) / h };
  };
  const all = (selector: string, within: Element | Document, tight = false) => [...within.querySelectorAll(selector)].map((el) => box(el, tight)).filter((b) => b.right > b.left);
  const end = box(coast).bottom, rest = end - 1;
  map = {
    heroEnd: box(hero).bottom, coastFrom: box(coast).top, coastEnd: end,
    foot: end - box(coast.querySelector('.shore')!).top,
    top: all('nav a, h1, .lead p', hero, true),
    end: all('.contact a', coast, true).map((b) => ({ ...b, top: b.top - rest, bottom: b.bottom - rest })),
    text: all('.words, .work article > *, .sites article, .sites .all, .writing > *, .path > *', document),
    gaps: all('.clearing', document),
  };
}

/** Draws one frame at the given hour. */
function draw(minutes: number) {
  const sun = place(minutes), roll = scrollY / canvas.clientHeight, style = getComputedStyle(root);
  const y = (down: number) => 1 - (down - roll);
  const seam = y(map.heroEnd), under = y(map.coastFrom);
  const where: Place | null = seam < 1.32 ? 'top' : under > -0.36 ? 'coast' : null;
  const near = (b: Box) => b.bottom > roll - 0.2 && b.top < roll + 1.2;
  sky!.draw({
    ...sun, time, place: where, roll, seam, under,
    shift: where === 'coast' ? y(map.coastEnd) : roll,
    fall: Math.min(1, Math.max(0, (roll - map.heroEnd + 0.5) / (map.coastFrom - map.heroEnd))),
    still: still.matches, page: page!, band: BAND[style.colorScheme] ?? BAND.light, moonPhase: phase,
    words: where === 'coast' ? map.end : map.top, foot: where === 'coast' ? map.foot : 0,
    boxes: map.text.filter(near).map((b) => [b.left, y(b.bottom), b.right, y(b.top)]),
    ledge: [map.text[0].left, 1 - map.text[0].top],
    gaps: map.gaps.filter(near).map((b) => [y((b.top + b.bottom) / 2), (b.bottom - b.top) / 2]),
  });
}
const phase = moonPhase(new Date());
const paper = () => linear(getComputedStyle(root).getPropertyValue('--bg-primary').trim());

function resize() {
  measure();
  const ratio = Math.min(devicePixelRatio, 1.75) * quality;
  const limit = Math.min(1, Math.sqrt(2.2e6 / (canvas.clientWidth * canvas.clientHeight * ratio * ratio)));
  const w = Math.round(canvas.clientWidth * ratio * limit);
  const h = Math.round(canvas.clientHeight * ratio * limit);
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
}

// ---- Frames ----------------------------------------------------------------------------------

let drawnAt = -1;
function tick(stamp: number) {
  frame = requestAnimationFrame(tick);
  // Inside the clouds nothing moves fast by itself, so half the frames will do until the page scrolls.
  const idle = scrollY === drawnAt && scrollY / canvas.clientHeight > map.heroEnd + 0.4 && (scrollY + innerHeight) / canvas.clientHeight < map.coastFrom;
  if (idle && stamp - last < 30) return;
  const gap = last ? stamp - last : 16;
  last = stamp;
  drawnAt = scrollY;
  const dt = Math.min(gap, 100) / 1000;
  time += dt;

  // Step the resolution down when frames keep arriving late.
  slow = Math.max(0, slow + (gap > (idle ? 60 : 26) ? 1 : -0.5));
  if (slow > 24 && quality > 0.4) {
    quality *= 0.75;
    slow = 0;
    resize();
  }

  const target = hour();
  shown += (target - shown) * (1 - Math.exp(-dt * 7));
  if (Math.abs(target - shown) < 0.02) shown = target;

  const goal = paper();
  page = page ? page.map((v, i) => v + (goal[i] - v) * (1 - Math.exp(-dt * 9))) : goal;
  draw(shown);
}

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
    place((shown = hour()));
    page = paper();
    draw(shown);
  });
}
const settle = () => sky && still.matches && once();

async function start() {
  if (sky) return;
  try {
    const [{ createSky, openingTime }, ...pictures] = await Promise.all([
      import('./renderer'),
      ...['clouds', 'coast', 'deck'].map((name) => fetch(`/sky/${name}.webp`).then((r) => r.blob()).then((b) => createImageBitmap(b))),
    ]);
    time = openingTime(innerWidth / innerHeight);
    resize();
    const made = createSky(canvas, pictures[0], pictures[1], pictures[2]);
    pictures.forEach((p) => p.close());
    if (!made) throw new Error('no WebGL');
    sky = made;
    // Compile and draw once out of sight, then fade in.
    const before = performance.now();
    place((shown = hour()));
    page = paper();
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
    lead(settle);
    run();
  } catch (error) {
    console.warn('Keeping the still picture:', error);
    sky = null;
    root.classList.remove('sky-wait', 'sky-late');
  }
}

canvas.addEventListener('webglcontextlost', () => {
  cancelAnimationFrame(frame);
  root.classList.remove('sky-live', 'sky-late', 'sky-wait');
  sky = null;
  lead(null);
});
const refit = () => {
  if (!sky) return;
  resize();
  settle();
};
// Also when a late font, a larger text size or a figure moves the page without moving the window.
const sizes = new ResizeObserver(refit);
for (const el of [document.body, document.getElementById('lead')!]) sizes.observe(el);
addEventListener('resize', refit);
addEventListener('scroll', settle, { passive: true });
document.addEventListener('visibilitychange', run);
still.addEventListener('change', () => sky && run());

// ---- The quick way down -----------------------------------------------------------------------
// The browser jumps to the coast, or hurries. This falls there, slowly enough to see the clouds go by.

document.querySelector('[data-drop]')?.addEventListener('click', (event) => {
  if (still.matches) return;
  event.preventDefault();
  const from = scrollY, to = document.documentElement.scrollHeight - innerHeight, long = Math.min(6500, 2600 + (to - from) / innerHeight * 260);
  const stops = new AbortController();
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(type, () => stops.abort(), { passive: true, signal: stops.signal });
  let begun = 0;
  const fall = (stamp: number) => {
    if (stops.signal.aborted) return;
    begun ||= stamp;
    const t = Math.min(1, (stamp - begun) / long);
    scrollTo(0, from + (to - from) * t * t * (3 - 2 * t));
    if (t < 1) requestAnimationFrame(fall);
    else {
      stops.abort();
      coast.querySelector<HTMLElement>('.contact a')!.focus({ preventScroll: true });
    }
  };
  requestAnimationFrame(fall);
});

// Ask first, so a browser without WebGL shows its picture at once and downloads nothing it cannot use.
const probe = document.createElement('canvas').getContext('webgl2');
probe?.getExtension('WEBGL_lose_context')?.loseContext();
if (!probe) root.classList.remove('sky-wait');
else if (document.readyState === 'complete') start();
else addEventListener('load', start, { once: true });
