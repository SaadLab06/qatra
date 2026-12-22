// What the assistant is doing, as one quiet line with light passing over its words. A new step takes the place of the
// old one, and each stays long enough to be read.

import { el } from './dom.js';
import { MS } from './motion.js';

const LEAST_MS = 300;

export function createWorking() {
  const node = el('p', { class: 'as-working' });
  let shown = null;
  let since = 0;
  let timer = 0;

  const stepOf = (line) => el('span', { class: 'as-step' }, line,
    el('span', { class: 'as-light', 'aria-hidden': 'true' }, el('span', {}, line)));

  function show(line) {
    const old = node.lastElementChild;
    shown = line;
    since = performance.now();
    node.append(stepOf(line));
    if (old) {
      old.classList.add('as-left');
      old.setAttribute('aria-hidden', 'true');
      setTimeout(() => old.remove(), MS.step);
    }
  }

  return {
    node,
    say(line) {
      clearTimeout(timer);
      if (!node.isConnected) { // a new wait begins
        node.replaceChildren();
        shown = null;
      }
      if (line === shown) {
        return;
      }
      const wait = LEAST_MS - (performance.now() - since);
      if (shown === null || wait <= 0) {
        show(line);
      } else {
        timer = setTimeout(() => show(line), wait);
      }
    },
  };
}
