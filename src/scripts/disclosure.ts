// Springs a <details> open and shut. Without this script the element still works, it just snaps.
// One number from 0 to 1 drives the height, the sign and the content, so they cannot drift apart,
// and pressing again midway turns that number around at the speed it already had.
import { Spring } from './spring';

for (const row of document.querySelectorAll<HTMLDetailsElement>('details[data-spring]')) {
  const summary = row.querySelector('summary')!;
  const body = summary.nextElementSibling as HTMLElement;
  let opening = row.open;
  let moving = false;
  let full = 0;

  const spring = new Spring(
    row.open ? 1 : 0,
    (open) => {
      if (!moving) return;
      body.style.height = `${Math.max(0, open) * full}px`;
      row.style.setProperty('--open', open.toFixed(3));
    },
    { rest: 0.001 },
  );
  const settled = () => {
    moving = false;
    row.open = opening;
    body.removeAttribute('style');
    row.style.removeProperty('--open');
  };

  summary.addEventListener('click', (event) => {
    event.preventDefault();
    opening = !opening;
    if (!moving) {
      moving = true;
      // Closed content has no height to measure, so hold it at zero before opening it.
      if (!row.open) {
        body.style.height = '0px';
        row.style.setProperty('--open', '0');
      }
      row.open = true;
      body.style.overflow = 'clip';
      full = body.scrollHeight;
    }
    spring.to(opening ? 1 : 0, settled);
  });
}
