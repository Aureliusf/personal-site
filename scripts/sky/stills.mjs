// Renders stills of the live scene with headless Chromium: the fallbacks for visitors without WebGL or on a slow
// connection, the strips on top of inner pages and the coast at the bottom of them, and contact sheets for looking at.
//
// Usage: CHROMIUM=/path/to/chromium PUPPETEER=/path/to/puppeteer-core node scripts/sky/stills.mjs <outdir> [--sheet] [--only=noon,dusk] [--shape=top-wide,gap] [--gpu] [--time=4.2]
import http from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import * as esbuild from 'esbuild';
import sharp from 'sharp';

const { default: puppeteer } = await import(createRequire(import.meta.url).resolve(process.env.PUPPETEER ?? 'puppeteer-core'));
const args = process.argv.slice(2);
const sheet = args.includes('--sheet');
const out = args.find((a) => !a.startsWith('--')) ?? 'static/sky';
mkdirSync(out, { recursive: true });

// alt, rising, share of the day gone
const MOMENTS = {
  dawn: [2.2, true, 0.02],
  morning: [17, true, 0.2],
  noon: [40, true, 0.5],
  golden: [5, false, 0.93],
  dusk: [-6.5, false, 1.04],
  night: [-30, false, 1.08],
  ...(sheet ? { predawn: [-5, true, -0.04], afternoon: [15, false, 0.8], sunset: [-1, false, 1.0] } : {}),
};
// The page's colour in each look, read from the stylesheet, and how dark or light its cloud may be.
const css = readFileSync('src/styles/global.css', 'utf8');
const PAPER = Object.fromEntries(['golden', 'dawn', 'morning', 'noon', 'dusk', 'night'].map((m) => {
  const rules = css.slice(css.indexOf(m === 'golden' ? ':root {' : `[data-moment='${m}']`)).split('}')[0];
  return [m, [rules.match(/--bg-primary: (#\w+)/)[1], /color-scheme: light/.test(rules) ? [0.47, 0.97] : [0, 0.052]]];
}));
const LOOKS = { predawn: 'dusk', afternoon: 'noon', sunset: 'golden' };
// Seconds into the race. Left out, each picture opens where the live scene opens for its shape.
// A sheet takes several, --time=0,10,20, to follow the boats round.
const times = args.find((a) => a.startsWith('--time='))?.slice(7).split(',').map(Number) ?? [null];
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const SHAPES = {
  'top-wide': [1920, 1080], 'top-tall': [900, 1600], 'top-pano': [2880, 960],
  gap: [1600, 1000], mist: [1600, 1000],
  'coast-wide': [1920, 1080], 'coast-tall': [900, 1600], 'coast-pano': [2880, 960],
  strip: [1980, 360], banner: [3600, 360],
};
if (sheet) for (const size of Object.values(SHAPES)) size.forEach((v, i) => (size[i] = Math.round(v * 0.36)));
const shapeOnly = args.find((a) => a.startsWith('--shape='))?.slice(8).split(',');
// Where the words stand in each picture, in heights of it, as the page lays them out: the links, the name and the role
// at the top, the address and the links at the coast. A picture is cropped at the sides to fit narrower windows, so
// these err to the low side.
const WORDS = {
  'top-tall': [[0.024, 0.03, 0.42, 0.07], [0.024, 0.09, 0.34, 0.31], [0.024, 0.32, 0.45, 0.45]],
  'top-wide': [[0.18, 0.03, 0.62, 0.07], [0.18, 0.09, 0.85, 0.4], [0.18, 0.41, 0.8, 0.53]],
  'top-pano': [[0.5, 0.03, 1.9, 0.07], [0.5, 0.09, 1.9, 0.4], [0.5, 0.41, 1.9, 0.53]],
  'coast-tall': [[0.024, 0.08, 0.42, 0.18], [0.024, 0.2, 0.45, 0.31]],
  'coast-wide': [[0.18, 0.09, 0.9, 0.32], [0.18, 0.35, 0.9, 0.42]],
  'coast-pano': [[0.5, 0.09, 1.9, 0.32], [0.5, 0.35, 1.9, 0.42]],
};
/** Everything but the hour that src/scripts/sky/home.ts would hand the scene for this picture. */
function scene(shape) {
  const words = (WORDS[shape] ?? []).map(([left, top, right, bottom]) => ({ left, top, right, bottom }));
  const rest = { roll: 0, shift: 0, seam: -9, under: 9, fall: 0.3, still: true, words, moonPhase: 0.36 };
  if (shape === 'gap') return { ...rest, place: null, roll: 3.55, gaps: [[0.5, 0.6]] };
  // The cloud behind the text of inner pages: all of it kept inside the band text reads well on.
  if (shape === 'mist') return { ...rest, place: null, roll: 1.9, boxes: [[-9, -9, 9, 9]] };
  if (shape.startsWith('coast')) return { ...rest, place: 'coast', foot: shape === 'coast-tall' ? 0.2 : 0.14, under: 1.6 };
  return { ...rest, place: shape.startsWith('top') ? 'top' : 'strip', seam: shape.startsWith('top') ? 0 : -9 };
}

const { outputFiles } = await esbuild.build({
  stdin: { contents: `export { createSky, openingTime } from './src/scripts/sky/renderer.ts'; export { linear } from './src/scripts/sky/palette.ts'`, resolveDir: process.cwd() },
  bundle: true, write: false, format: 'iife', globalName: 'sky',
});
const page = `<!doctype html><script>${outputFiles[0].text}</script>`;
const server = http.createServer((q, r) => {
  if (q.url.endsWith('.webp')) return r.writeHead(200, { 'content-type': 'image/webp' }).end(readFileSync(`static/sky${q.url}`));
  r.writeHead(200, { 'content-type': 'text/html' }).end(page);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--no-sandbox', '--ignore-gpu-blocklist', ...(args.includes('--gpu')
    ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
});
const jobs = Object.entries(SHAPES).filter(([shape]) => !shapeOnly || shapeOnly.includes(shape)).flatMap(([shape, size]) => Object.keys(MOMENTS).filter((m) => !only || only.includes(m)).flatMap((m) => times.map((at) => [shape, size, m, at])));
// One tab: a background tab never finishes decoding the atlas, and the software renderer
// already uses every core.
{
  const tab = await browser.newPage();
  tab.on('console', (m) => console.log(m.text()));
  await tab.goto(`http://127.0.0.1:${server.address().port}/`);
  for (let job; (job = jobs.shift()); ) {
    const [shape, [w, h], moment, at] = job;
    const name = times.length > 1 ? `${moment}${at}` : moment;
    const url = await tab.evaluate(async (w, h, [alt, rising, day], time, rest, [page, band]) => {
      // One context per tab: compiling the shader costs more than drawing with it.
      if (!window.live) {
        const images = await Promise.all(['/clouds.webp', '/coast.webp', '/deck.webp'].map(async (src) => {
          const image = Object.assign(new Image(), { src });
          await image.decode();
          return image;
        }));
        const canvas = document.createElement('canvas');
        window.live = { canvas, sky: sky.createSky(canvas, ...images) };
      }
      const { canvas, sky: s } = window.live;
      Object.assign(canvas, { width: w, height: h });
      s.draw({ ...rest, alt, rising, day, time: time ?? sky.openingTime(w / h), page: sky.linear(page), band });
      return canvas.toDataURL('image/png');
    }, w, h, MOMENTS[moment], at, scene(shape), PAPER[LOOKS[moment] ?? moment]);
    const png = Buffer.from(url.split(',')[1], 'base64');
    const file = path.join(out, `${name}-${shape}.${sheet ? 'png' : 'webp'}`);
    const image = sharp(png);
    const info = await (sheet ? image.png() : image.webp({ quality: 74, smartSubsample: true })).toFile(file);
    console.log(file, `${(info.size / 1024).toFixed(0)} KB`);
  }
}
if (!sheet && !only && !shapeOnly) {
  // The share image: golden hour with the name set in the site's own face.
  const data = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
  const face = data('node_modules/@fontsource-variable/ysabeau-office/files/ysabeau-office-latin-wght-normal.woff2', 'font/woff2');
  const tab = await browser.newPage();
  await tab.setViewport({ width: 1200, height: 630 });
  await tab.setContent(`<style>@font-face{font-family:Y;src:url(${face});font-weight:1 1000}
    body{margin:0;height:630px;color:#fff;font-family:Y;background:url(${data(path.join(out, 'golden-top-wide.webp'), 'image/webp')}) 50% 40%/cover}
    div{padding:34px 136px}b{display:block;font-size:132px;font-weight:600;line-height:.86;letter-spacing:-.035em}p{margin:20px 0;font-size:32px;font-weight:540}</style>
    <div><b>Aurelio<br>Florez</b><p>AI and operations engineer</p></div>`);
  await tab.evaluate(() => document.fonts.ready);
  await sharp(await tab.screenshot({ type: 'png' })).png({ palette: true, quality: 90 }).toFile('static/images/og.png');
}
await browser.close();
server.close();

if (sheet) {
  for (const [shape, [w, h]] of Object.entries(SHAPES).filter(([shape]) => !shapeOnly || shapeOnly.includes(shape))) {
    const names = ['predawn', 'dawn', 'morning', 'noon', 'afternoon', 'golden', 'sunset', 'dusk', 'night'].filter((n) => !only || only.includes(n)).flatMap((n) => (times.length > 1 ? times.map((at) => n + at) : n));
    const cols = w < h ? 5 : w / h > 4 ? 1 : 3, tw = w, th = Math.round((tw * h) / w);
    const parts = await Promise.all(names.map(async (n, i) => ({
      input: await sharp(path.join(out, `${n}-${shape}.png`)).resize(tw, th).toBuffer(),
      left: (i % cols) * tw, top: Math.floor(i / cols) * th,
    })));
    await sharp({ create: { width: cols * tw, height: Math.ceil(names.length / cols) * th, channels: 3, background: '#000' } }).composite(parts).png().toFile(path.join(out, `sheet-${shape}.png`));
  }
}
