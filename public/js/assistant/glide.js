// The window grows and shrinks with what is in it, and its top edge glides to the new height. The window itself takes
// its new size at once. What moves is painted: the header and the thread, the two sheets of paper (the paper and its
// edge) and the shadow all start where the top edge was and slide home together, on one curve. The sheets only move, so
// their corners are never stretched. A change during a glide starts from where the edge is on the screen.

import { isCalm, MS, phone, play } from './motion.js';

export function glideHeight(node, { content, sheets, shade }) {
  let height = 0;
  let running = [];

  function settle() {
    running.forEach((animation) => animation.cancel());
    running = [];
  }

  new ResizeObserver(([entry]) => {
    const next = entry.borderBoxSize[0].blockSize;
    const grown = next - height;
    const first = height === 0;
    height = next;
    if (first || !next || isCalm() || phone.matches || !node.classList.contains('as-open')) {
      settle();
      return;
    }
    const left = running.length ? new DOMMatrixReadOnly(getComputedStyle(content).transform).m42 : 0;
    settle();
    const from = grown + left;
    if (Math.abs(from) < 0.5) {
      return;
    }
    const slide = [{ transform: `translateY(${from}px)` }, { transform: 'none' }];
    running = [
      ...[content, ...sheets].map((part) => play(part, slide, MS.glide)),
      play(shade, [{ transform: `scaleY(${(next - from) / next})` }, { transform: 'none' }], MS.glide),
    ];
    running[0].onfinish = () => { running = []; };
  }).observe(node, { box: 'border-box' });
}
