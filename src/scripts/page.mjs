// Where on the page the water may be: thick round the chart, thinner and thinner away from it, and never near anything to read.
// Everything is measured in pixels from the corner of the canvas.

export const ease = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

/** Milliseconds until the next beat of a clock that everything drawn on the page by script keeps, `rate` beats a second: 30, or 15.
 * Things that move together then share a frame, and the browser composes the page once for all of them. */
export const beat = (rate) => { const long = 1000 / rate; return long - (performance.now() % long); };

/** A number from 0 to 1 that is always the same for the same two whole numbers. */
export const chance = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
/** The same, but smooth from one whole number to the next. */
const cloud = (x, y) => {
  const c = Math.floor(x), r = Math.floor(y), u = ease(x - c), v = ease(y - r), row = (b) => chance(c, b) * (1 - u) + chance(c + 1, b) * u;
  return row(r) * (1 - v) + row(r + 1) * v;
};

/** How much water there is at a point of the chart, from 1 to 0. It has no straight edge anywhere. */
export function depth(x, y) {
  const up = Math.max(0, 14 - y) / 250, down = Math.max(0, y - 112) / 185, west = Math.max(0, -330 - x) / 330, east = Math.max(0, x - 420) / 900;
  const away = Math.hypot(up, down, west, east);
  return 1 - ease(away + (cloud(x / 74, y / 58) + 0.5 * cloud(x / 31 + 9, y / 27) - 0.75) * 0.75 * Math.min(1, away * 4));
}

/** Looks the page over. `place` is the box of the chart's first 100 units, `lines` the lines that the bars keep off. */
export function survey(canvas, place, lines) {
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
  const points = lines.flatMap((path) => {
    const at = path.getScreenCTM(), long = path.getTotalLength(), n = Math.ceil(long * Math.max(Math.abs(at.a), Math.abs(at.d)) / 6);
    return Array.from({ length: n + 1 }, (_, i) => { const p = path.getPointAtLength((long * i) / n).matrixTransform(at); return [p.x - box.left, p.y - box.top]; });
  }).filter(([x, y]) => x > -20 && x < box.width + 20 && y > -20 && y < box.height + 20);

  /** How far a point is from the nearest thing to read. */
  const clear = (x, y) => { let least = Infinity; for (const [a, b, c, d] of rects) least = Math.min(least, Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - d))); return least; };
  /** How freely water stands beside words: nothing up close, all of it further off, with a frayed border between. */
  const tight = Math.min(1, Math.max(0.6, box.width / 1000)), loose = (x, y, from, over) => ease((clear(x, y) - from - cloud(x / 46 + 5, y / 38) * over * tight * 0.7) / (over * tight));
  const offLines = (x, y, room) => { for (const [a, b] of points) if (Math.abs(a - x) < room && Math.abs(b - y) < room && Math.hypot(a - x, b - y) < room) return false; return true; };
  return { wide: box.width, high: box.height, end: Math.min(box.width, document.documentElement.clientWidth), unit, left, top, rects, clear, loose, offLines, box, water: (x, y) => depth((x - left) / unit, (y - top) / unit) };
}

/** A picture of how strongly the land shows, to be used as its mask. */
export function dissolve(page) {
  const step = 8, small = document.createElement('canvas'), pen = small.getContext('2d'), w = small.width = Math.ceil(page.wide / step), h = small.height = Math.ceil(page.high / step), dots = pen.createImageData(w, h);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const x = ((c + 0.5) / w) * page.wide, y = ((r + 0.5) / h) * page.high, much = page.water(x, y); dots.data[(r * w + c) * 4 + 3] = much > 0.01 ? 255 * much * page.loose(x, y, 7, 44) : 0; }
  pen.putImageData(dots, 0, 0); return `url(${small.toDataURL()})`;
}
