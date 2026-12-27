// Traces the skylines of the coast in static/boats/coast.webp into src/data/ridges.json: the high
// mountains, the green hills and the cliffs, each as it shows above the one in front of it, and the
// waterline. The home page draws its four lines from them. Run it again if the coast changes.
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const { data, info } = await sharp('static/boats/coast.webp').extractChannel(0).raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height / 8; // eight tiles: 0 is the outline, 5 how far away the land is
const FROM = 0.04 * W, TO = 0.83 * W, STEP = 4;
// In the units of the drawing: how far apart two lines stay, and how high the waterline sits.
const LEAST = 11, SEA = 12;
const at = (tile, x, y) => data[(tile * H + y) * W + x] / 255;
/** Top of the land no further away than `far`, up from the sea, as a share of the width drawn. */
const top = (x, far) => {
  for (let y = 0; y < H; y++) if (at(0, x, y) > 0.5 && at(5, x, y) ** 2 < far) return (H - y) / (TO - FROM);
  return 0;
};
const columns = Array.from({ length: Math.floor((TO - FROM) / STEP) + 1 }, (_, i) => Math.round(FROM + i * STEP));
const lines = [1, 0.68, 0.3].map((far) => columns.map((x) => 1000 * top(x, far)));
lines.push(columns.map(() => 0));
/** Rounds off what is too small to draw. */
const soften = (line, reach = 5) => line.map((_, i) => {
  let sum = 0, all = 0;
  for (let k = -reach; k <= reach; k++) if (line[i + k] !== undefined) { const w = reach + 1 - Math.abs(k); sum += w * line[i + k]; all += w; }
  return sum / all;
});
/** Ramer, Douglas and Peucker: keeps the corners that matter. */
const simplify = (points, off) => {
  const [a, b] = [points[0], points.at(-1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let most = 0, k = 0;
  points.forEach(([x, y], i) => {
    const d = Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / l;
    if (d > most) [most, k] = [d, i];
  });
  return most > off ? [...simplify(points.slice(0, k + 1), off).slice(0, -1), ...simplify(points.slice(k), off)] : [a, b];
};
// From the sea up, so each line can keep its distance from the one below.
for (let k = lines.length - 2; k >= 0; k--) lines[k] = lines[k].map((y, i) => Math.max(y, lines[k + 1][i] + LEAST));
const ridges = lines.map((line) => simplify(soften(line).map((y, i) => [+((i * 1000) / (columns.length - 1)).toFixed(1), +(y + SEA).toFixed(1)]), 0.14));
writeFileSync('src/data/ridges.json', `${JSON.stringify(ridges)}\n`);
console.log(ridges.map((r) => `${r.length} points, up to ${Math.max(...r.map(([, y]) => y))}`).join('\n'));
