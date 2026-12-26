// The hour. It is the time in Miami until someone moves the control at the bottom of the page, and then it is theirs for
// the rest of the visit. This sets the colours and pictures of every page. The live scene on the home page follows it.
import { miamiClock, momentOf, sunAt } from './sun.mjs';

const root = document.documentElement;
const form = document.getElementById('day') as HTMLFormElement;
const input = form.querySelector('input')!;
const output = form.querySelector('output')!;
const button = form.querySelector('button')!;
const dot = form.querySelector('circle')!;

const { day, offset } = miamiClock(new Date());
const now = () => miamiClock(new Date()).minutes;
const heights = Array.from({ length: 289 }, (_, i) => sunAt(i * 5, day, offset).alt);
const sunrise = heights.findIndex((alt) => alt > 0) * 5;
const sunset = (288 - [...heights].reverse().findIndex((alt) => alt > 0)) * 5;

let chosen: number | null = null;
try {
  const saved = sessionStorage.getItem('sky');
  if (saved !== null) chosen = Number(saved);
} catch {}

/** The hour to show, in minutes since midnight. */
export const hour = () => chosen ?? now();

let follow: (() => void) | null = null;
/** Hands the hour over to the live scene, which calls place() itself as it moves there. Null takes it back. */
export function lead(changed: (() => void) | null) {
  follow = changed;
  if (!changed) place(hour());
}

const y = (alt: number) => (34 - 24 * Math.tanh(alt / 38)).toFixed(1);
form.querySelector('.path')!.setAttribute('d', `M${heights.map((alt, i) => `${i} ${y(alt)}`).join('L')}`);

const clock = (minutes: number) => {
  const m = Math.floor(minutes) % 1440;
  return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}`;
};

// EST in winter, EDT in summer.
const zoned = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' });
const zone = () => zoned.formatToParts(new Date()).find(({ type }) => type === 'timeZoneName')!.value;

function label() {
  const text = `${clock(hour())} ${zone()}`;
  if (output.textContent !== text) {
    output.textContent = text;
    input.setAttribute('aria-valuetext', text);
    document.querySelectorAll('[data-hour]').forEach((el) => (el.textContent = text));
  }
  if (chosen === null) input.value = String(Math.floor(hour() / 5) * 5);
  button.hidden = chosen === null;
}

/** Everything outside the scene that depends on the hour. Returns the sun. */
export function place(minutes: number) {
  const { alt, rising } = sunAt(minutes, day, offset);
  dot.setAttribute('cx', String(minutes / 5));
  dot.setAttribute('cy', y(alt));
  const moment = momentOf(alt, rising);
  if (root.dataset.moment !== moment) root.dataset.moment = moment;
  return { alt, rising, day: (minutes - sunrise) / (sunset - sunrise) };
}

function refresh() {
  label();
  if (follow) follow();
  else place(hour());
}

function choose(minutes: number | null) {
  chosen = minutes;
  try {
    if (minutes === null) sessionStorage.removeItem('sky');
    else sessionStorage.setItem('sky', String(minutes));
  } catch {}
  refresh();
}

input.addEventListener('input', () => choose(input.valueAsNumber));
button.addEventListener('click', () => {
  choose(null);
  input.focus();
});
// The browser only scrolls the range itself into view. The time under it has to show too.
const whole = form.parentElement!;
const reveal = () => form.querySelector(':focus-visible') && (whole.offsetHeight < innerHeight ? whole : form).scrollIntoView({ block: 'nearest' });
form.addEventListener('focusin', () => requestAnimationFrame(reveal));
form.addEventListener('input', reveal);
form.addEventListener('submit', (event) => event.preventDefault());

form.hidden = false;
if (chosen !== null) input.value = String(chosen);
refresh();
setInterval(() => chosen === null && refresh(), 5000);
