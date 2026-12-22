// Where the walkthrough's card goes, beside what it shows. Sizes and points are in px, a rectangle is
// `{ x, y, width, height }`. Nothing here touches the page.

const EDGE = 16;
const BESIDE = 18;

const clamp = (value, low, high) => Math.min(Math.max(value, low), Math.max(low, high));

// Whether two rectangles share any room.
export const overlap = (a, b) => (
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
);

// Where the page scrolls to show `target` with its card, and where the card stands. All in the page's coordinates.
// The card goes on the side the text runs to, then on the other, then under.
export function sceneOf({ target, card, view, pageHeight, rtl }) {
  const left = target.x - BESIDE - card.width;
  const right = target.x + target.width + BESIDE;
  const sides = [
    { x: left, fits: left >= EDGE },
    { x: right, fits: right + card.width <= view.width - EDGE },
  ];
  const side = (rtl ? sides : sides.reverse()).find(({ fits }) => fits);
  const x = side?.x ?? clamp(target.x + (target.width - card.width) / 2, EDGE, view.width - EDGE - card.width);
  const y = side ? target.y + (target.height - card.height) / 2 : target.y + target.height + BESIDE;

  const top = Math.min(target.y, y);
  const bottom = Math.max(target.y + target.height, y + card.height);
  const room = view.height - 2 * EDGE;
  const wanted = bottom - top <= room ? (top + bottom - view.height) / 2
    : target.height <= room ? bottom + EDGE - view.height // the target's top leaves the window, so the card covers nothing
      : top - 2 * EDGE;
  const scroll = clamp(wanted, 0, pageHeight - view.height);
  return { scroll, x, y: clamp(y, scroll + EDGE, scroll + view.height - card.height - EDGE) };
}
