// A ship-to-shore crane in characters, at the end of each of the four lines: it takes containers off a ship, sets them down on
// the quay and puts them back. Everything moves by whole characters, as in a terminal.

const SMALL = { rows: 5, cols: 17, ship: 7, legs: [8, 12], slots: [2, 5, 15], top: 1 };
const LARGE = { rows: 7, cols: 27, ship: 10, legs: [12, 18], slots: [2, 6, 22, 25], top: 2 };
/** What sets one crane apart from the next: where in its round it starts, in seconds, how long it takes and what it moves. */
const CRANES = [
  { start: 9.5, pace: 1, jobs: [[1, 2], [0, 3], [3, 0], [2, 1]] },
  { start: 31, pace: 1.14, jobs: [[0, 2], [2, 0]] },
  { start: 20, pace: 0.93, jobs: [[0, 3], [1, 2], [3, 1], [2, 0]] },
  { start: 47, pace: 1.07, jobs: [[1, 3], [3, 1]] },
];

/** The round of a crane as steps of time: where the gantry, the trolley and the hook are at the end of each, and what is where. */
function plan({ pace, jobs }, { slots, rows, top }) {
  const low = rows - 2, high = top + 1, steps = [];
  // The small quay has room for one container: it goes ashore and back.
  const [out] = jobs, work = slots.length > 3 ? jobs : [[out[0], 2], [2, out[0]]];
  let now = { gantry: 0, trolley: slots[work.at(-1)[1]], hook: high, held: false, full: slots.map((_, i) => i < 2) };
  const go = (time, change) => { const next = { ...now, ...change }; steps.push([time * pace, now, next]); now = next; };
  const put = (slot, there) => ({ held: !there, full: now.full.map((is, i) => (i === slot ? there : is)) });
  const travel = (slot) => go(0.9 + Math.abs(slots[slot] - now.trolley) * 0.2, { trolley: slots[slot] });
  work.forEach(([from, to], i) => {
    travel(from); go(0.4, {}); go(1.5, { hook: low }); go(0.7, {}); go(0, put(from, false)); go(0.5, {}); go(1.7, { hook: high });
    go(0.3, {}); travel(to); go(0.5, {}); go(1.7, { hook: low }); go(0.6, {}); go(0, put(to, true)); go(0.6, {}); go(1.3, { hook: high });
    go(1.2, {}); go(2, { gantry: i % 2 ? 0 : 1 }); go(1.4, {});
  });
  return steps;
}

const plans = [LARGE, SMALL].map((size) => CRANES.map((crane) => plan(crane, size)));

/** Crane `k` at `t` seconds, as three sheets of text to lay on each other: the steel, the containers and the one on the hook. */
export function crane(k, t, small = false) {
  const { rows, cols, ship, legs, slots, top } = small ? SMALL : LARGE, steps = plans[+small][k], round = steps.reduce((sum, [time]) => sum + time, 0);
  let left = (t + CRANES[k].start) % round, i = 0;
  while (left >= steps[i][0]) left -= steps[i++][0];
  const [time, was, will] = steps[i], f = left / time, eased = f * f * (3 - 2 * f), at = (key) => Math.round(was[key] + (will[key] - was[key]) * eased);
  const [gantry, trolley, hook] = ['gantry', 'trolley', 'hook'].map(at), [steel, stack, load] = Array.from({ length: 3 }, () => Array.from({ length: rows }, () => Array(cols).fill(' ')));
  const write = (sheet, row, col, text) => [...text].forEach((c, n) => { if (c !== ' ' && col + n >= 0 && col + n < cols) for (const s of [steel, stack, load]) s[row][col + n] = s === sheet ? c : ' '; });
  const [a, b] = legs.map((x) => x + gantry), low = rows - 2, middle = (a + b) / 2;
  // The mast and its stays, the boom, the legs.
  for (let r = 0; r < top; r++) { write(steel, r, middle, '|'); write(steel, r, middle - 5 - 5 * r, "__--'"); write(steel, r, middle + 1 + 3 * r, "'-_"); }
  if (!small) write(steel, 1, middle - 1, '/|\\');
  write(steel, top, gantry, '='.repeat(cols - 1));
  for (let r = top + 1; r <= low; r++) { write(steel, r, a, '|'); write(steel, r, b, '|'); }
  if (!small) { write(steel, top + 2, a + 1, '-----'); write(steel, low, a - 1, '/|\\'); write(steel, low, b - 1, '/|\\'); }
  // The ship and the quay.
  write(steel, rows - 1, 0, `\\${'_'.repeat(ship - 2)}/`); write(steel, rows - 1, ship, '='.repeat(cols - ship));
  slots.forEach((x, n) => { if (was.full[n]) write(stack, low, x - 1, '[=]'); });
  write(steel, top, trolley - 1, '[+]');
  for (let r = top + 1; r < hook; r++) write(steel, r, trolley, '|');
  if (was.held) write(load, hook, trolley - 1, '[=]'); else if (hook < low || !was.full[slots.indexOf(trolley)]) write(steel, hook, trolley - 1, '-+-');
  return [steel, stack, load].map((sheet) => sheet.map((row) => row.join('')).join('\n'));
}
