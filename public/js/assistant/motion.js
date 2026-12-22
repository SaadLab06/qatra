// The assistant's timings and curves, in ms. css/assistant.css holds the same numbers for what the style sheet moves.
// What comes in starts fast and settles, what leaves starts slowly, and what pops goes a little past its size first.

export const MS = { step: 180, base: 200, glide: 240 };
export const OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const phone = matchMedia('(max-width: 640px)');
export const finger = matchMedia('(pointer: coarse)');

// Whether the visitor asked for less motion. Nothing then moves, and only fades are left.
export const isCalm = () => calm.matches;

// Plays frames on an element and returns the animation, or null when nothing should move.
export const play = (node, frames, duration, easing = OUT) => (
  isCalm() ? null : node.animate(frames, { duration, easing })
);
