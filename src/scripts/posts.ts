// The picture beside a post list. It shows the post under the pointer or the focus and slides level
// with its row. BaseHead.astro hands the same picture over to the post's cover when you follow a row.
import { Spring } from './spring';

for (const list of document.querySelectorAll<HTMLElement>('[data-posts]')) {
  const card = list.querySelector<HTMLElement>('.card')!;
  const rows = [...list.querySelectorAll<HTMLAnchorElement>('.post-row')];
  const y = new Spring(0, (value) => (card.style.transform = `translateY(${value}px)`));

  function show(row: HTMLAnchorElement) {
    if (!card.offsetParent) return;
    if (card.dataset.y) {
      // A page transition left the picture beside another row.
      y.jump(Number(card.dataset.y));
      delete card.dataset.y;
    }
    const side = card.parentElement!;
    const box = row.getBoundingClientRect();
    const middle = box.top + box.height / 2 - side.getBoundingClientRect().top;
    const most = side.offsetHeight - card.offsetTop - card.offsetHeight;
    y.to(Math.max(0, Math.min(most, middle - card.offsetTop - card.offsetHeight / 2)));

    if (card.dataset.post === row.pathname) return;
    card.dataset.post = row.pathname;
    const art = row.querySelector('template')!.content.firstElementChild!.cloneNode(true) as HTMLElement;
    card.append(art);
    // The new picture fades in on top; whatever was under it goes once it is covered.
    const covered = [...card.children].slice(0, -1);
    art.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' }).finished.then(
      () => covered.forEach((old) => old.remove()),
      () => {},
    );
  }

  for (const row of rows) {
    row.addEventListener('pointerenter', (event) => event.pointerType === 'mouse' && show(row));
    row.addEventListener('focus', () => row.matches(':focus-visible') && show(row));
  }
}
