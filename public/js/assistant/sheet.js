// On a phone the window is a sheet: a finger drags it down by its header, and lets it go to close it or to have it come
// back. It leaves from where the finger let go.

import { phone } from './motion.js';

const FLICK = 0.4; // px a millisecond

export function dragToClose(node, header, close) {
  let grip = null;
  let moved = 0;

  function letGo(event) {
    if (event.pointerId !== grip?.id) {
      return;
    }
    const speed = moved / Math.max(1, event.timeStamp - grip.time);
    grip = null;
    node.style.transition = '';
    node.style.transform = '';
    if (moved > node.offsetHeight / 4 || speed > FLICK) {
      close();
    }
  }

  header.addEventListener('pointerdown', (event) => {
    if (phone.matches && event.button === 0 && !event.target.closest('button')) {
      grip = { id: event.pointerId, y: event.clientY, time: event.timeStamp };
      moved = 0;
      header.setPointerCapture(event.pointerId);
    }
  });
  header.addEventListener('pointermove', (event) => {
    if (event.pointerId === grip?.id) {
      const way = event.clientY - grip.y;
      moved = way > 0 ? way : -6 * Math.log1p(-way / 6); // it gives a little upwards, then holds
      node.style.transition = 'none';
      node.style.transform = `translateY(${moved}px)`;
    }
  });
  // Without this the browser takes a flick for a throw of the page, and swallows the next tap while it lasts.
  header.addEventListener('touchmove', (event) => {
    if (grip && event.cancelable) {
      event.preventDefault();
    }
  }, { passive: false });
  header.addEventListener('pointerup', letGo);
  header.addEventListener('pointercancel', letGo);
}
