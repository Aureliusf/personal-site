// Renders static/boats/<moment>-<width>.webp from the live scene, one for each frame in src/scripts/boats/frame.ts:
// what About shows before the scene loads, with reduced motion and without WebGL. Run it again after changing anything in src/scripts/boats.
//
// Usage: CHROMIUM=/path/to/chromium PUPPETEER=/path/to/puppeteer-core node scripts/boats/stills.mjs
//   [--out=dir] [--time=0,10,20] [--only=noon,dusk] [--frames=390,1440]
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import * as esbuild from 'esbuild';
import sharp from 'sharp';

const { default: puppeteer } = await import(createRequire(import.meta.url).resolve(process.env.PUPPETEER ?? 'puppeteer-core'));
const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const out = flag('out') ?? 'static/boats';
const times = flag('time')?.split(',').map(Number) ?? [null];
const only = flag('only')?.split(','), frames = flag('frames')?.split(',').map(Number);
/** Width of each still in pixels, by the width of window it is for. Phones have two or three to a point. */
const WIDTHS = { 390: 960, 768: 1280, 1024: 1536, 1440: 1920, 1920: 2240, 2560: 2560 };

// Height of the sun, climbing or not, share of the day gone.
const MOMENTS = {
  dawn: [2.2, true, 0.02],
  morning: [17, true, 0.2],
  noon: [40, true, 0.5],
  golden: [5, false, 0.93],
  dusk: [-6.5, false, 1.04],
  night: [-30, false, 1.08],
};

const { outputFiles } = await esbuild.build({
  stdin: { contents: `export { createScene, OPENING } from './src/scripts/boats/scene.ts'; export { FRAMES } from './src/scripts/boats/frame.ts'`, resolveDir: process.cwd() },
  bundle: true, write: false, format: 'iife', globalName: 'boats',
});
const face = 'node_modules/@fontsource-variable/reddit-sans/files/reddit-sans-latin-wght-normal.woff2';
const page = `<!doctype html><style>@font-face{font-family:'Reddit Sans Variable';src:url(/face.woff2);font-weight:200 900}</style><script>${outputFiles[0].text}</script>`;
const server = http.createServer((q, r) => {
  if (q.url === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end(page);
  const file = q.url === '/face.woff2' ? face : /^\/(clouds|coast)\.webp$/.test(q.url) && `static/boats${q.url}`;
  return file ? r.end(readFileSync(file)) : r.writeHead(404).end();
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--no-sandbox', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const tab = await browser.newPage();
tab.on('console', (m) => console.log(m.text()));
tab.on('pageerror', (e) => console.log(e.message));
await tab.goto(`http://127.0.0.1:${server.address().port}/`);
for (const [moment, sun] of Object.entries(MOMENTS).filter(([m]) => !only || only.includes(m))) for (const [name, width] of Object.entries(WIDTHS).filter(([n]) => !frames || frames.includes(Number(n)))) for (const at of times) {
  const url = await tab.evaluate(async (name, w, [alt, rising, day], time) => {
    if (!window.live) {
      await document.fonts.load('700 92px "Reddit Sans Variable"');
      const images = await Promise.all(['/clouds.webp', '/coast.webp'].map(async (src) => {
        const image = Object.assign(new Image(), { src });
        await image.decode();
        return image;
      }));
      const canvas = document.createElement('canvas');
      window.live = { canvas, scene: boats.createScene(canvas, ...images) };
    }
    const frame = boats.FRAMES.find((one) => one.name === name);
    Object.assign(window.live.canvas, { width: w, height: Math.round((w / frame.width) * frame.height) });
    window.live.scene.draw({ alt, rising, day, time: time ?? boats.OPENING, moonPhase: 0.36 }, frame);
    return window.live.canvas.toDataURL('image/png');
  }, Number(name), width, sun, at);
  const file = path.join(out, `${moment}-${name}${at === null ? '' : `-${at}s`}.webp`);
  const { size } = await sharp(Buffer.from(url.split(',')[1], 'base64')).webp({ quality: 74, smartSubsample: true }).toFile(file);
  console.log(file, `${(size / 1024).toFixed(0)} KB`);
}
await browser.close();
server.close();
