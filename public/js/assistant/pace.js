// The words of an answer come in at a steady speed, whole words only, however the account sends them. The page is never
// more than a quarter of a second behind.

import { isCalm } from './motion.js';

const SLOWEST = 5; // ms a character
const BEHIND = 250;

// `next()` is called when more words can be shown.
export function createPace(next) {
  let key = null;
  let at = 0;
  let last = 0;
  let asked = false;

  return {
    // What to show of the text `name`, whose latest words are `text`. A new name starts from nothing.
    shown(name, text) {
      const now = performance.now();
      if (name !== key) {
        key = name;
        at = 0;
        last = now;
      }
      const missing = text.length - at;
      if (isCalm() || document.hidden) {
        at = text.length;
      } else if (missing > 0) {
        at = Math.min(text.length, at + Math.min(64, now - last) / Math.min(SLOWEST, BEHIND / missing));
      }
      last = now;
      if (at >= text.length) {
        at = text.length;
        return text;
      }
      if (!asked) {
        asked = true;
        requestAnimationFrame(() => {
          asked = false;
          next();
        });
      }
      const reached = text.slice(0, Math.ceil(at));
      return reached.slice(0, Math.max(reached.lastIndexOf(' '), reached.lastIndexOf('\n'), 0));
    },
  };
}
