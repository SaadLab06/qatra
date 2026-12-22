// The assistant's few movements. Each one says where something came from or went, and none runs when the visitor asked
// for less motion.

export const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Plays frames on an element and resolves when they end.
export async function play(node, frames, duration, easing = EASE) {
  if (!calm.matches) {
    await node.animate(frames, { duration, easing }).finished.catch(() => {});
  }
}
