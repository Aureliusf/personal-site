// Where on the page the water may be: thick round the chart, thinner and thinner away from it, and never near anything to read.
// Everything is measured in pixels from the corner of the canvas.

export const ease = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

/** How often the water and the cranes move, in times a second. It is less on a slow machine. */
export const tempo = { rate: 15 };

/** Milliseconds until the next beat of a clock that everything drawn on the page by script keeps, `rate` beats a second.
 * Things that move together then share a frame, and the browser composes the page once for all of them. */
export const beat = (rate = tempo.rate) => { const long = 1000 / rate; return long - (performance.now() % long); };

/** A number from 0 to 1 that is always the same for the same two whole numbers. */
export const chance = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
/** The same, but smooth from one whole number to the next. The numbers it goes between are worked out once, for 256 each way. */
const known = new Float64Array(65536).fill(-1);
const post = (c, r) => { const i = ((c & 255) << 8) | (r & 255); return known[i] < 0 ? (known[i] = chance((c << 24) >> 24, (r << 24) >> 24)) : known[i]; };
const cloud = (x, y) => {
  const c = Math.floor(x), r = Math.floor(y), u = ease(x - c), v = ease(y - r);
  return (post(c, r) * (1 - u) + post(c + 1, r) * u) * (1 - v) + (post(c, r + 1) * (1 - u) + post(c + 1, r + 1) * u) * v;
};

/** Does long work a few milliseconds at a time, so that the page answers in between. `work` is a generator that stops after
 * each of its parts, and is given up when `stale` says so. */
export async function share(work, stale = () => false) {
  for (;;) {
    const from = performance.now(); let part; do part = work.next(); while (!part.done && performance.now() - from < 8);
    if (part.done) return part.value;
    await new Promise((done) => { setTimeout(done); }); if (stale()) return;
  }
}

/** How much water there is at a point of the chart, from 1 to 0. It has no straight edge anywhere. */
export function depth(x, y) {
  const up = Math.max(0, 14 - y) / 250, down = Math.max(0, y - 112) / 185, west = Math.max(0, -330 - x) / 330, east = Math.max(0, x - 420) / 900;
  const away = Math.sqrt(up * up + down * down + west * west + east * east);
  // Without looking at the clouds, where they make no difference.
  if (!away || away > 1.57) return +!away;
  return 1 - ease(away + (cloud(x / 74, y / 58) + 0.5 * cloud(x / 31 + 9, y / 27) - 0.75) * 0.75 * Math.min(1, away * 4));
}

/** Looks the page over. `place` is the box of the chart's first 100 units. */
export function survey(canvas, place) {
  const box = canvas.getBoundingClientRect(), zero = place.getBoundingClientRect(), unit = zero.width / 100, left = zero.left - box.left, top = zero.top - box.top;
  const here = (r) => r.width && r.height && r.bottom > box.top - 60 && r.top < box.bottom + 60, rects = [];
  const add = (r) => { if (here(r)) rects.push([r.left - box.left, r.top - box.top, r.right - box.left, r.bottom - box.top]); };
  const main = canvas.closest('main') ?? document.body, range = document.createRange(), words = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    const { currentNode: node } = words, { parentElement: parent } = node;
    if (!node.data.trim() || parent.closest('style, script') || !here(parent.getBoundingClientRect()) || !parent.checkVisibility({ visibilityProperty: true })) continue;
    range.selectNodeContents(node); for (const r of range.getClientRects()) add(r);
  }
  for (const thing of main.querySelectorAll('button, img, .tabs, .cases, .graph, .layout, .projects, [data-crane]')) add(thing.getBoundingClientRect());

  // A few bars may show between the lines of the code sample. Boats keep out of the whole of it.
  // The box itself is as high as its longest sample, so only what shows counts.
  const whole = [...main.querySelectorAll('.listing .panel > *')].filter((one) => one.checkVisibility({ visibilityProperty: true })).map((one) => one.getBoundingClientRect()).filter(here).map((r) => [r.left - box.left, r.top - box.top, r.right - box.left, r.bottom - box.top]);

  /** How far a point is from the nearest thing to read. Beyond `FAR` it no longer matters, so each square of the page knows only what is near it. */
  const FAR = 128, squares = new Map(), square = (x, y) => Math.floor(x / FAR) * 4096 + Math.floor(y / FAR);
  for (const one of rects) for (let x = Math.floor(one[0] / FAR) - 1; x <= one[2] / FAR + 1; x++) for (let y = Math.floor(one[1] / FAR) - 1; y <= one[3] / FAR + 1; y++) { const at = square(x * FAR, y * FAR); squares.get(at)?.push(one) ?? squares.set(at, [one]); }
  const clear = (x, y) => { let least = Infinity; for (const [a, b, c, d] of squares.get(square(x, y)) ?? []) { const dx = Math.max(a - x, 0, x - c), dy = Math.max(b - y, 0, y - d); least = Math.min(least, dx * dx + dy * dy); } return Math.sqrt(least); };
  /** How freely water stands beside words: nothing up close, all of it further off, with a frayed border between. */
  const tight = Math.min(1, Math.max(0.6, box.width / 1000)), loose = (x, y, from, over) => { const past = clear(x, y) - from, room = over * tight; return past <= 0 ? 0 : past >= room * 1.7 ? 1 : ease((past - cloud(x / 46 + 5, y / 38) * room * 0.7) / room); };
  return { wide: box.width, high: box.height, end: Math.min(box.width, document.documentElement.clientWidth), unit, left, top, rects, whole, clear, loose, water: (x, y) => depth((x - left) / unit, (y - top) / unit) };
}

/** A picture of how strongly the land shows, to be used as its mask. It is made a row at a time. */
export function* dissolve(page) {
  const step = 8, small = document.createElement('canvas'), pen = small.getContext('2d'), w = small.width = Math.ceil(page.wide / step), h = small.height = Math.ceil(page.high / step), dots = pen.createImageData(w, h);
  for (let r = 0; r < h; r++) { for (let c = 0; c < w; c++) { const x = ((c + 0.5) / w) * page.wide, y = ((r + 0.5) / h) * page.high, much = page.water(x, y); dots.data[(r * w + c) * 4 + 3] = much > 0.01 ? 255 * much * page.loose(x, y, 7, 44) : 0; } yield; }
  pen.putImageData(dots, 0, 0); return `url(${small.toDataURL()})`;
}
