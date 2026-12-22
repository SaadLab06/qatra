// The assistant's button: a pill of ink that folds into a disc with a chevron while the window is open, and closes it.
// The pill's face keeps its size and is clipped down to the disc at its end, so nothing in it is laid out again.

import { el, icon } from './dom.js';
import { isCalm, MS, phone, play } from './motion.js';

const LEAVES_MS = 150;

export function createLauncher({ words, rtl, onPress }) {
  const face = el('span', { class: 'as-face' }, icon('ask'), el('span', { class: 'as-word' }, words.ask));
  const node = el('button', {
    class: 'as-launcher as-gone', type: 'button', 'aria-label': words.launch, 'aria-expanded': 'false', 'aria-controls': 'as-panel',
  }, face, el('span', { class: 'as-chevron' }, icon('fold')));
  let folded = false;
  let folding = null;
  let leaving = 0;

  // A round corner of 23px is as deep as the pill's own, so the first frame looks like the pill. 26px make the disc.
  const whole = 'inset(0px 0px 0px 0px round 23px)';
  const disc = rtl ? 'inset(0px calc(100% - 52px) 0px 0px round 26px)' : 'inset(0px 0px 0px calc(100% - 52px) round 26px)';

  function fold(next, instant) {
    if (next === folded) {
      return;
    }
    const from = folding?.playState === 'running' ? getComputedStyle(face).clipPath : next ? whole : disc;
    folding?.cancel();
    folding = null;
    folded = next;
    node.classList.toggle('as-instant', instant);
    node.classList.toggle('as-folded', folded);
    if (!instant && !isCalm() && !phone.matches) {
      folding = play(face, [{ clipPath: from }, { clipPath: next ? disc : whole }], next ? MS.base : MS.glide);
    }
  }

  node.addEventListener('click', onPress);
  return {
    node,
    // `open` is the window's state, `shown` whether the page wants the button at all, `instant` for the keyboard.
    draw({ open, shown, instant }) {
      const was = !node.classList.contains('as-gone');
      node.setAttribute('aria-label', open ? words.close : words.launch);
      node.setAttribute('aria-expanded', open);
      node.classList.toggle('as-gone', !shown);
      clearTimeout(leaving);
      if (!shown && was && folded && !open) {
        leaving = setTimeout(() => fold(false, true), LEAVES_MS); // it goes as a disc, and is a pill again unseen
      } else {
        fold(open, instant || !was || !shown);
      }
    },
  };
}
