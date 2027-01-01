// Screenshots open full screen. The browser animates between the two boxes.
import { reducedMotion } from './spring';

const swap = (update: () => void) => {
  if (!('startViewTransition' in document) || reducedMotion()) return void update();
  return document.startViewTransition(update).finished;
};

for (const button of document.querySelectorAll<HTMLButtonElement>('button.zoomable')) {
  const image = button.querySelector('img')!;
  button.addEventListener('click', () => {
    const dialog = document.createElement('dialog');
    dialog.className = 'zoom';
    dialog.setAttribute('aria-label', image.alt);
    const large = image.cloneNode() as HTMLImageElement;
    large.removeAttribute('loading');
    large.removeAttribute('class');
    if (button.dataset.full) large.src = button.dataset.full;
    dialog.append(large);

    let closing = false;
    const close = async () => {
      if (closing) return;
      closing = true;
      large.style.setProperty('view-transition-name', 'zoom');
      await swap(() => {
        large.style.removeProperty('view-transition-name');
        image.style.setProperty('view-transition-name', 'zoom');
        dialog.close();
        dialog.remove();
      });
      image.style.removeProperty('view-transition-name');
      button.focus({ preventScroll: true });
    };
    dialog.addEventListener('click', close);
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      close();
    });

    image.style.setProperty('view-transition-name', 'zoom');
    swap(() => {
      image.style.removeProperty('view-transition-name');
      large.style.setProperty('view-transition-name', 'zoom');
      document.body.append(dialog);
      dialog.showModal();
    });
  });
}
