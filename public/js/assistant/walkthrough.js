// The walkthrough: the page dims for a moment with a bright opening over one thing, a ring stays on it, and a small
// card beside it says why, with Back, Next and a way out. It only points. Clicks go through it, and it never clicks or
// types for the visitor. What it stands on is laid in the page's own coordinates, so it scrolls with the page.

import { withPageAmounts } from './amounts.js';
import { el, iconButton } from './dom.js';
import { MS, play } from './motion.js';
import { sceneOf } from './place.js';

const AROUND = 8;
const DIM_MS = 3000;

// `spots` gives the element and the name of each target. `onStep(kept)` runs as a step starts, with the
// rectangles of the window to keep clear, and `onEnd()` once the walk is over.
export function createWalkthrough({ lang, words, rtl, spots, onStep, onEnd }) {
  const shade = el('div', { class: 'as-shade' });
  const ring = el('div', { class: 'as-ring g2-hole g2-box g2-edge' });
  const spot = el('div', { class: 'as-spot', 'aria-hidden': 'true' }, shade, ring);

  const count = el('p', { class: 'as-count' });
  const title = el('h2', { class: 'as-card-title', id: 'as-card-title' });
  const note = el('p', { class: 'as-note', id: 'as-card-note', dir: 'auto' });
  const back = el('button', { class: 'as-text', type: 'button', onclick: () => go(step - 1) }, words.back);
  const next = el('button', { class: 'as-pill', type: 'button', onclick: () => (step + 1 < stops.length ? go(step + 1) : stop()) });
  const quit = iconButton('close', words.stop, () => stop());
  const card = el('section', { class: 'as-card g2-box g2-edge', role: 'dialog', 'aria-labelledby': 'as-card-title', 'aria-describedby': 'as-card-note' },
    el('span', { class: 'as-float' }), el('div', { class: 'as-card-head' }, title, count, quit), note, el('div', { class: 'as-choices' }, next, back));

  let stops = [];
  let step = -1;
  let dimmed = 0;
  let lit = null;

  // Where the target is in the page now, with some air around it.
  function rectangleOf(node) {
    const box = node.getBoundingClientRect();
    return {
      x: box.x + window.scrollX - AROUND,
      y: box.y + window.scrollY - AROUND,
      width: box.width + 2 * AROUND,
      height: box.height + 2 * AROUND,
    };
  }

  function lay() {
    const target = rectangleOf(spots.get(stops[step].target).node);
    const view = { width: document.documentElement.clientWidth, height: window.innerHeight };
    const scene = sceneOf({
      target, view, rtl, card: { width: card.offsetWidth, height: card.offsetHeight },
      pageHeight: document.documentElement.scrollHeight,
    });
    spot.style.translate = `${target.x}px ${target.y}px`;
    spot.style.width = `${target.width}px`;
    spot.style.height = `${target.height}px`;
    card.style.translate = `${scene.x}px ${scene.y}px`;
    return { target, scene };
  }

  function light(node) {
    lit?.classList.remove('is-shown');
    lit = node;
    lit?.classList.add('is-shown'); // the shop lights the lamp (css/shop.css)
  }

  function go(to) {
    const first = step === -1;
    const before = { spot: spot.style.translate, width: spot.style.width, height: spot.style.height };
    step = to;
    const { target, note: reason } = stops[step];
    const { node, name } = spots.get(target);
    title.textContent = name;
    note.textContent = withPageAmounts(reason, lang);
    count.textContent = words.count(step + 1, stops.length);
    count.hidden = stops.length === 1;
    back.hidden = step === 0;
    next.textContent = step + 1 < stops.length ? words.next : words.done;
    light(node);

    const { target: box, scene } = lay();
    if (!first) {
      void play(spot, [
        { translate: before.spot, width: before.width, height: before.height },
        { translate: spot.style.translate, width: spot.style.width, height: spot.style.height },
      ], MS.glide);
    }
    void play(card, [{ opacity: 0, translate: `${scene.x}px ${scene.y + 6}px` }, { opacity: 1, translate: `${scene.x}px ${scene.y}px` }], MS.base);
    window.scrollTo({ top: scene.scroll }); // smooth, unless the visitor asked for less motion (css/base.css)

    clearTimeout(dimmed);
    shade.classList.add('as-on');
    dimmed = setTimeout(() => shade.classList.remove('as-on'), DIM_MS);
    next.focus({ preventScroll: true });
    onStep([box, { x: scene.x, y: scene.y, width: card.offsetWidth, height: card.offsetHeight }]
      .map((rectangle) => ({ ...rectangle, y: rectangle.y - scene.scroll })));
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      stop();
    }
  }
  const again = () => step >= 0 && lay();

  function stop() {
    if (step === -1) {
      return;
    }
    step = -1;
    clearTimeout(dimmed);
    shade.classList.remove('as-on');
    light(null);
    spot.remove();
    card.remove();
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', again);
    onEnd();
  }

  return {
    stop,
    // Starts from the visitor's click on Show me.
    start(list) {
      stop();
      stops = list.filter(({ target }) => spots.get(target)?.node.isConnected);
      if (!stops.length) {
        return;
      }
      document.body.append(spot, card);
      document.addEventListener('keydown', onKey);
      window.addEventListener('resize', again);
      go(0);
    },
  };
}
