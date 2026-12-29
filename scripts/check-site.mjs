// Fails if any internal URL in the built site does not resolve to a built file.
// Usage: node scripts/check-site.mjs [dist directory]
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const SITE = 'https://aurelioflorez.com';
const dist = path.resolve(process.argv[2] ?? 'dist');

// A set of exact paths keeps lookups case-sensitive on macOS, like production.
const files = new Set(
  readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(dist, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'),
    ),
);
const problems = new Set();
let checked = 0;

const read = (file) => readFileSync(path.join(dist, file), 'utf8');
const matches = (text, regex) => [...text.matchAll(regex)].map((match) => match[1]);
const decodeEntities = (text) =>
  text
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&(quot|apos|lt|gt);/g, (_, name) => ({ quot: '"', apos: "'", lt: '<', gt: '>' })[name])
    .replaceAll('&amp;', '&');

// Mirrors Cloudflare Pages: exact file, extensionless .html, or directory index.
function resolves(pathname) {
  const target = pathname.slice(1);
  const bare = target.replace(/\/$/, '');
  return [target, `${bare}.html`, bare ? `${bare}/index.html` : 'index.html'].some((file) =>
    files.has(file),
  );
}

function check(file, value) {
  try {
    const base = new URL(`/${file.replace(/(^|\/)index\.html$/, '$1')}`, SITE);
    const url = new URL(value, base);
    if (url.host !== base.host || url.pathname.startsWith('/cdn-cgi/')) return;
    checked += 1;
    if (!resolves(decodeURIComponent(url.pathname))) problems.add(`${file}: broken URL ${value}`);
  } catch {
    problems.add(`${file}: malformed URL ${value}`);
  }
}

// One pass over comments, whole script/style elements and other tags, so markup
// inside comments and scripts is never read as links.
const TOKENS =
  /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1[^>]*>|<[a-z](?:"[^"]*"|'[^']*'|[^'">])*>/gi;
const OPENING_TAG = /^<[a-z](?:"[^"]*"|'[^']*'|[^'">])*>/i;

function htmlUrls(html) {
  const urls = [];
  for (const [token] of html.matchAll(TOKENS)) {
    const tag = token.match(OPENING_TAG)?.[0] ?? '';
    for (const [, name, raw] of tag.matchAll(/([^\s"'<>/=]+)\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/g)) {
      const value = decodeEntities(raw.replace(/^(["'])([\s\S]*)\1$/, '$2')).trim();
      if (/^(href|src)$/i.test(name)) urls.push(value);
      // Meta tags such as og:image hold absolute URLs.
      if (/^content$/i.test(name) && value.startsWith(`${SITE}/`)) urls.push(value);
      if (/^srcset$/i.test(name)) {
        urls.push(...matches(value, /([^\s,]\S*[^\s,])(?:\s+[\d.]+[wx])?\s*(?:,|$)/g));
      }
    }
  }
  return urls;
}

const sameSiteUrls = (text) =>
  matches(text, /(https?:\/\/aurelioflorez\.com[^\s"'<>()[\]`]*)/g).map((url) =>
    url.replace(/[.,;:!?]+$/, ''),
  );
const rssGuids = (xml) => matches(xml, /<guid\b[^>]*>([^<]*)<\/guid>/g).map(decodeEntities);

const feeds = {
  'rss.xml': (xml) => [
    ...matches(xml, /<link>([^<]*)<\/link>/g).map(decodeEntities),
    ...rssGuids(xml),
  ],
  'sitemap.xml': (xml) => matches(xml, /<loc>([^<]*)<\/loc>/g).map(decodeEntities),
  'llms.txt': sameSiteUrls,
  'llms-full.txt': sameSiteUrls,
  '.well-known/agent-profile.json': sameSiteUrls,
  '.well-known/ai-catalog.json': sameSiteUrls,
};

for (const file of files) {
  if (file.endsWith('.html')) htmlUrls(read(file)).forEach((url) => check(file, url));
}
for (const [file, extract] of Object.entries(feeds)) {
  if (!files.has(file)) {
    problems.add(`missing ${file}`);
    continue;
  }
  const urls = extract(read(file));
  if (urls.length === 0) problems.add(`${file}: no URLs found`);
  urls.forEach((url) => check(file, url));
}

// Cloudflare Pages shows the homepage for unknown addresses only while no 404.html exists.
if (files.has('404.html')) problems.add('404.html stops unknown addresses from showing the homepage');
if (files.has('rss.xml')) {
  const guids = rssGuids(read('rss.xml'));
  for (const guid of new Set(guids.filter((value, index) => guids.indexOf(value) !== index))) {
    problems.add(`rss.xml: duplicate guid ${guid}`);
  }
}

if (problems.size > 0) {
  console.error([...problems].join('\n'));
  console.error(`\ncheck:site found ${problems.size} problem(s) across ${checked} internal URLs.`);
  process.exit(1);
}
console.log(`check:site passed: ${checked} internal URLs resolve.`);
