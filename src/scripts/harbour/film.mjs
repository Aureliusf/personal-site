// How everything afloat gets to the screen. Where it goes is worked out fifteen times a second and about half a second ahead,
// and handed to the browser as animations to run by itself. So all glides at the full rate of the display, and goes on doing so
// while the page is busy with something else.

/** Seconds between two frames, how many are worked out ahead, and with how few left the browser gets the next ones. */
export const STEP = 1 / 15;
const LEAD = 11, LOW = 4, MS = STEP * 1000;

/** A frame is `move` and `seen`, a transform and an opacity, and `rig`, the transform of a part, if there is one. */
export function film() {
  /** When the last frame is due, and the last one that the browser has. */
  let due = 0, given = 0, now = 0; const things = new Set();
  /** Takes the next frame of a thing. A new one is on the screen at once, so it gets the frames until then too. */
  const shoot = (thing, frame) => {
    if (!things.has(thing)) { things.add(thing); thing.frames = []; given = 0; for (let k = Math.floor((due - now) / MS); k > 0; k--) thing.frames.push(frame()); }
    thing.frames.push(frame());
  };
  const cut = (thing) => { thing.art.remove(); things.delete(thing); };
  /** Takes a thing away once its last frame has been seen. */
  const end = (thing) => { thing.last = due; };

  const hand = (part, keys) => {
    const { film: was } = part, last = keys.at(-1), moves = Object.keys(last).filter((key) => keys.some((one) => one[key] !== last[key]));
    Object.assign(part.style, last); part.film = null;
    if (moves.length) { part.film = part.animate(keys.map((one) => Object.fromEntries(moves.map((key) => [key, one[key]]))), { duration: (keys.length - 1) * MS, fill: 'both' }); part.film.startTime = due - (keys.length - 1) * MS; }
    was?.cancel();
  };
  /** Has `step` work out the frames that are missing, three at a time at most, and hands them on. */
  const roll = (step) => {
    now = document.timeline.currentTime;
    // After a pause, or when the page has been held up for longer than there were frames, everything goes on from where it lies.
    const late = now - given; if (late > 0) { due += late; for (const one of things) { one.last += late; one.frames.splice(0, one.frames.length - 1 - Math.round((due - now) / MS)); } }
    for (let k = 0; k < 3 && due < now + LEAD * MS; k++) { due += MS; step(STEP); for (const { last, frames } of things) if (last < due) frames.push(frames.at(-1)); }
    for (const thing of things) { while (thing.frames.length > 1 && due - (thing.frames.length - 2) * MS <= now) thing.frames.shift(); if (thing.last <= now) cut(thing); }
    if (given - now > LOW * MS) return; given = due;
    for (const { art, rig, frames } of things) { hand(art, frames.map(({ move, seen }) => ({ transform: move, opacity: seen }))); if (rig) hand(rig, frames.map((one) => ({ transform: one.rig }))); }
  };
  /** On another page all is somewhere else at once, and not on its way there. */
  const jump = () => { for (const thing of things) if (thing.last) cut(thing); else things.delete(thing); };
  return { shoot, cut, end, jump, roll, clear: () => { for (const thing of things) cut(thing); } };
}
