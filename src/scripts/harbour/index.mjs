// What a click on the open water does: one brings a boat, each time another kind, and two in the same place drop a buoy.
import { share } from '../page.mjs';
import { ripple } from './kinds.mjs';
import { film as rolling } from './film.mjs';
import { fleet as sailing } from './fleet.mjs';
import { regatta } from './regatta.mjs';

/** Milliseconds in which a second click makes it a double one, and how near to the first it has to be, in pixels. */
const TWICE = 280, NEAR = 26;
const ORDER = ['container', 'optimist', 'cruise', 'tug', 'yacht', 'tanker', 'fishing', 'pilot', 'sail'];

export function harbour({ canvas, water, calm, still, ...chart }) {
  const film = rolling(), fleet = sailing({ canvas, water, film, ...chart }), race = regatta({ fleet, water, film }); let page = null, queue = [...ORDER], first = null, spent = null, pressed = null, few = false;
  // Two taps in a row do not zoom the page. Scrolling and pinching stay as they are.
  canvas.closest('main').style.touchAction = 'manipulation';

  const measure = (looked) => {
    page = looked; still.style.visibility = calm.matches ? '' : 'hidden'; if (calm.matches) return;
    // A course laid on the page as it was does not fit another.
    race.clear(); fleet.measure(page);
    // The map of the water is made ahead of the first click, bit by bit.
    const work = fleet.prepare(); setTimeout(() => share(work, () => work !== fleet.prepare()));
  };
  const at = (event) => { const box = canvas.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
  const wet = (event, [x, y]) => page && !calm.matches && event.isPrimary !== false && !event.button && !event.target.closest?.('a, button, summary, input, label, select, textarea') && page.water(x, y) > 0.05 && fleet.sea().words(x, y) > 6 && fleet.sea().land(x, y) > 3;
  const close = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < NEAR;

  const spawn = ([x, y]) => {
    // Too far from the lanes for a ship, or no room in them: the next small one comes, and the ship waits its turn.
    for (const kind of queue) if (fleet.launch(kind, x, y)) { queue = [...queue.filter((one) => one !== kind), kind]; break; }
    fleet.thin(page.unit < 0.9 ? few ? 3 : 5 : few ? 5 : 12);
  };
  /** The first click has waited long enough, or something else came between. */
  const settle = () => { if (!first) return; clearTimeout(first.timer); const { spot } = first; first = null; race.wait(false); if (page && !calm.matches) spawn(spot); };
  const answer = ([x, y]) => { const ring = ripple(), art = ring.firstChild; ring.style.transform = `translate(${x}px,${y}px)`; art.addEventListener('animationend', () => ring.remove()); fleet.layer.append(ring); };

  addEventListener('pointerdown', (event) => {
    const spot = at(event); pressed = null; if (!wet(event, spot)) return;
    // While the second click is on its way the first one waits for it.
    if (first && close(spot, first.spot)) clearTimeout(first.timer); else settle();
    pressed = spot;
  }, { passive: true });
  addEventListener('pointerup', (event) => {
    const was = pressed, spot = at(event); pressed = null; if (!was) return;
    if (!wet(event, spot) || Math.hypot(spot[0] - was[0], spot[1] - was[1]) > 8 || !getSelection().isCollapsed) return settle();
    if (first) { clearTimeout(first.timer); spent = { spot: first.spot, when: event.timeStamp }; first = null; race.wait(false); race.drop(...spent.spot); return; }
    // A third click on the same spot belongs to the two before it.
    if (spent && event.timeStamp - spent.when < TWICE && close(spot, spent.spot)) return;
    answer(spot); race.wait(true); first = { spot, timer: setTimeout(settle, TWICE) };
  }, { passive: true });
  const stop = () => { if (pressed) { pressed = null; settle(); } };
  addEventListener('pointercancel', stop, { passive: true }); addEventListener('blur', stop);
  // A double click on the water selects no words. On the words it does.
  addEventListener('mousedown', (event) => { if (event.detail > 1 && wet(event, at(event))) event.preventDefault(); });
  calm.addEventListener('change', () => { if (!page) return; race.clear(); fleet.clear(); measure(page); });

  const step = (gone) => { fleet.step(gone); race.step(gone); };
  return { measure, step: (gone) => { if (!page || !fleet.ready()) return; film.roll(step); fleet.trail(gone); }, /** Fewer boats from now on, for a slow machine. */ fewer: () => { few = true; } };
}
