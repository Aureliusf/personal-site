// One highlight per group of choices. It slides to the chosen one, so you see what changed to what.
import { SNAP, Spring } from './spring';

export function follow(group: HTMLElement, chosen: () => HTMLElement | null | undefined) {
  const pill = group.querySelector<HTMLElement>('.pill')!;
  const place = () => (pill.style.transform = `translate(${left.value}px, ${top.value}px)`);
  const left: Spring = new Spring(0, () => place(), SNAP);
  const top: Spring = new Spring(0, () => place(), SNAP);
  const width = new Spring(0, (w) => (pill.style.width = `${w}px`), SNAP);
  const height = new Spring(0, (h) => (pill.style.height = `${h}px`), SNAP);
  const move = (how: 'to' | 'jump') => {
    const target = chosen();
    if (!target) return;
    left[how](target.offsetLeft);
    top[how](target.offsetTop);
    width[how](target.offsetWidth);
    height[how](target.offsetHeight);
  };
  new ResizeObserver(() => move('jump')).observe(group);
  return () => move('to');
}
