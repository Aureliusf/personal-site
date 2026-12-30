// Runs the scene on the About page. It loads once the page has settled, only when the picture is on
// screen, and stops whenever nobody can see it. With reduced motion, a data saver, no graphics hardware, a
// machine too slow to keep it sharp or a lost graphics context, the still underneath stays.
import { lightAt } from './sun.mjs';
import { FRAMES } from './frame';
import type { Scene } from './scene';

const canvas = document.querySelector<HTMLCanvasElement>('.boats canvas')!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

let scene: Scene | null = null;
let state: 'idle' | 'loading' | 'ready' | 'off' = 'idle';
let seen = false;
let frame = 0, last = 0, time = 0, slow = 0;
/** Share of full resolution, lowered on slow machines. */
let quality = 1;
/** Fewest canvas pixels across one CSS pixel. Coarser than that, the still looks better. */
const COARSEST = 0.6;
let light = lightAt(new Date()), lit = 0;
let shape = FRAMES[0];

function resize() {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h) return;
  shape = FRAMES.findLast(({ from }) => matchMedia(`(min-width: ${from}em)`).matches)!;
  const ratio = quality * Math.min(devicePixelRatio, 2, Math.sqrt(1.6e6 / (w * h)));
  const width = Math.round(w * ratio), height = Math.round(h * ratio);
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
}

function draw() {
  if (performance.now() - lit > 5000) [light, lit] = [lightAt(new Date()), performance.now()];
  scene!.draw({ ...light, time }, shape);
}

function tick(stamp: number) {
  frame = requestAnimationFrame(tick);
  const gap = last ? stamp - last : 16;
  last = stamp;
  time += Math.min(gap, 100) / 1000;
  // Step the resolution down when frames keep arriving late, and sooner when they are very late.
  // 30 a second is on time: browsers hold to that when saving power, at any resolution.
  slow = Math.max(0, slow + (gap > 40 ? Math.min(6, gap / 26) : -0.5));
  if (slow > 24) {
    if (canvas.width * 0.75 < COARSEST * canvas.clientWidth) return stop();
    quality *= 0.75;
    slow = 0;
    resize();
  }
  draw();
}

/** Back to the still, for good. */
function stop() {
  state = 'off';
  cancelAnimationFrame(frame);
  delete canvas.dataset.live;
}

/** Starts, stops or loads, whichever the moment calls for. */
function run() {
  cancelAnimationFrame(frame);
  last = 0;
  if (reduced.matches) return void delete canvas.dataset.live;
  if (!seen || document.hidden) return;
  if (state === 'idle') load();
  if (state !== 'ready') return;
  canvas.dataset.live = '';
  frame = requestAnimationFrame(tick);
}

async function load() {
  // Ask first: a browser without WebGL downloads nothing it cannot use.
  const probe = document.createElement('canvas').getContext('webgl2');
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  if (!probe || saver) return void (state = 'off');
  state = 'loading';
  try {
    const [{ createScene, OPENING }, clouds, coast] = await Promise.all([
      import('./scene'),
      ...['clouds', 'coast'].map(async (name) => {
        const reply = await fetch(`/boats/${name}.webp`);
        if (!reply.ok) throw new Error(reply.statusText);
        return createImageBitmap(await reply.blob());
      }),
      // The numbers on the sails are drawn in the page's own face.
      document.fonts.ready,
    ] as const);
    time = OPENING;
    resize();
    scene = createScene(canvas, clouds, coast);
    clouds.close();
    coast.close();
    if (!scene || scene.software()) throw new Error('no graphics hardware');
    // Compile and draw once out of sight, then fade in.
    draw();
    scene.finish();
    if (state === 'loading') state = 'ready';
  } catch {
    state = 'off';
  }
  run();
}

canvas.addEventListener('webglcontextlost', stop);
new ResizeObserver(() => {
  if (state !== 'ready') return;
  resize();
  draw();
}).observe(canvas);
document.addEventListener('visibilitychange', run);
reduced.addEventListener('change', run);

function start() {
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    run();
  }).observe(canvas);
}
const settled = () => (document.readyState === 'complete' ? start() : addEventListener('load', start, { once: true }));
const page = document as Document & { prerendering?: boolean };
if (page.prerendering) document.addEventListener('prerenderingchange', settled, { once: true });
else settled();
