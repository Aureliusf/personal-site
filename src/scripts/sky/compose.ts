// Fits the scene round the words, at the top of the page and again at the coast. The page says where its words
// stand, and this decides how high the horizon is, how tall the mountains may be, where the moon hangs, how much
// cloud there is and where the sky darkens.
// The live scene and the stills both go through here, so no window shape can put rock, cloud or moon
// behind white text. All lengths are in heights of the picture; a Box is measured from its top left.

export interface Box { left: number; top: number; right: number; bottom: number }

export interface Composition {
  /** Horizon at rest, from the bottom of the picture. */
  horizon: number;
  /** Middle of the Picos across the picture, then the land's scale across and up. */
  coast: [number, number, number];
  /** Across the picture and up from the horizon. No size when there is no room for it. */
  moon: [number, number, number];
  /** Scale and place of the big cloud, and whether a second one fits on the left. */
  cloud: [number, number, boolean];
  /** Where the sky falls off behind the words: centre and reach of two soft ellipses, then their strength. */
  shades: [number[], number[], [number, number]];
}

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Skyline of static/sky/coast.webp, highest point per tenth of a unit from -1.75. */
const CREST = [0.13, 0.122, 0.123, 0.158, 0.184, 0.183, 0.165, 0.127, 0.152, 0.169, 0.159, 0.166, 0.167, 0.185, 0.207, 0.207, 0.198, 0.147, 0.219, 0.175, 0.113, 0.07, 0.04, 0.014];
const crest = (from: number, to: number) => {
  let top = 0;
  for (let i = Math.floor((from + 1.75) * 10); i <= Math.floor((to + 1.75) * 10); i++) top = Math.max(top, CREST[i] ?? 0);
  return top;
};

/** Open sky between the words and whatever is under them. */
const GAP = 0.03;
/** Over the clouds the land stands this much lower, in its own scale, and only the peaks show. shader.ts has the same number. */
const SUNK = 0.085;

/** The open sky over the clouds, the coast at the end, or the shallow crop of the first on inner pages. */
export type Place = 'top' | 'coast' | 'strip';

/** foot is how much of the bottom of the picture has text on it. */
export function compose(aspect: number, words: Box[], place: Place, foot = 0): Composition {
  const strip = place === 'strip', top = place === 'top';
  const wide = strip ? 1 : smooth(0.6, 1.35, aspect), sunk = place === 'coast' ? 0 : SUNK;
  const end = words.length ? Math.max(...words.map((w) => w.bottom)) : 0;
  // The horizon goes as high as it likes to, but leaves the mountains some room under the words.
  const like = strip ? 0.5 : top ? 0.35 + 0.03 * wide : Math.max(0.275, foot + 0.1);
  const horizon = strip ? like : Math.min(like, 1 - end - (top ? 0.13 : 0.19));
  const across = strip ? Math.max(1.75, aspect * 0.36) : Math.max(0.78 + 0.32 * wide, aspect * 0.53);
  const middle = aspect * (strip ? 0.6 : top ? 0.5 + 0.02 * wide : 0.42 + 0.18 * wide);
  let size = strip ? 0.62 : 0.33 + 0.24 * wide + (top ? 0.05 : 0);
  const cloudX = strip ? 0.72 : 0.98 - 0.14 * wide;

  let up = strip ? Math.min(across, 2.1) : across;
  for (const w of words) {
    const room = 1 - w.bottom - GAP - horizon;
    up = Math.min(up, room / Math.max(0.02, crest((w.left - 0.06 - middle) / across, (w.right + 0.06 - middle) / across) - sunk));
  }
  up = Math.max(up, across * 0.4);

  // The big cloud steps back on a narrow screen until it stands beside the words or below them.
  const rise = top || strip ? -0.11 : 0;
  const behind = (w: Box) => aspect * cloudX - 0.49 * size < w.right + 0.02 && horizon + rise + 0.97 * size > 1 - w.bottom - 0.02;
  for (const least = size * 0.5; size > least && words.some(behind);) size -= 0.01;

  // The nearest place to where the moon would like to be that is clear of words, cloud and peaks. Over the clouds
  // the words leave faster than the moon does, so there it may not hang above any of them either.
  const wish = strip ? [0.36 * aspect, 0.36] : top ? [(0.8 - 0.22 * wide) * aspect, 0.42] : [(0.84 - 0.35 * wide) * aspect, 0.5 + 0.06 * wide];
  const tower = { left: aspect * cloudX - 0.49 * size, top: horizon + rise + 0.97 * size };
  let moon: [number, number, number] = [wish[0] / aspect, wish[1], 1];
  if (words.length) {
    let best = Infinity;
    for (let x = 0.05; x <= aspect - 0.05; x += 0.01) for (let y = 0.94; y > horizon + 0.05; y -= 0.01) {
      const away = Math.min(...words.map((w) => Math.hypot(Math.max(w.left - x, 0, x - w.right), Math.max(y - (1 - w.top), 0, 1 - w.bottom - y))));
      const rock = horizon + up * (crest((x - 0.05 - middle) / across, (x + 0.05 - middle) / across) - sunk) + 0.04;
      if (away < 0.05 || y < rock || (x > tower.left - 0.03 && y < tower.top + 0.03)) continue;
      if (top && words.some((w) => x > w.left - 0.05 && x < w.right + 0.05 && y > 1 - w.bottom)) continue;
      const cost = Math.hypot(x - wish[0], y - horizon - wish[1]) + 3 * Math.max(0, 0.1 - away);
      if (cost < best) { best = cost; moon = [x / aspect, y - horizon, 1]; }
    }
    if (best === Infinity) moon[2] = 0;
  }

  const all = words.reduce((a, b) => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) }), words[0]);
  const last = words[words.length - 1];
  const ellipse = (b: Box, x: number, y: number, drop: number) => [(b.left + b.right) / 2, 1 - (b.top + b.bottom) / 2 - drop, (b.right - b.left) / 2 + x, (b.bottom - b.top) / 2 + y];
  return {
    horizon,
    coast: [middle, across, up],
    moon,
    cloud: [size, cloudX, !strip && aspect * cloudX - 3.76 * size > (all?.right ?? 0) + 0.1],
    shades: all
      ? [ellipse(all, 0.48, 0.16, 0), ellipse(last, 0.3, 0.1, 0.04), [0.44, 0.62]]
      : [[0.2 * aspect, 0.64, aspect / 2.1, 0.37], [0, 0, 1, 1], [0.3, 0]],
  };
}
