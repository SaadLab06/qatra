// Where things go: the panel in the window, and the walkthrough's card beside what it shows. Sizes and points are in
// px, a rectangle is `{ x, y, width, height }`. Nothing here touches the page.

export const EDGE = 16;
const BESIDE = 18;

const clamp = (value, low, high) => Math.min(Math.max(value, low), Math.max(low, high));

// The panel's place is kept as a share of the free room, 0 to 1 each way, so it holds in a window of any size.
export function pointOf(place, size, view) {
  return {
    x: EDGE + clamp(place.x, 0, 1) * Math.max(0, view.width - size.width - 2 * EDGE),
    y: EDGE + clamp(place.y, 0, 1) * Math.max(0, view.height - size.height - 2 * EDGE),
  };
}

export function placeOf(point, size, view) {
  const share = (value, room) => (room > 0 ? clamp((value - EDGE) / room, 0, 1) : 0);
  return {
    x: share(point.x, view.width - size.width - 2 * EDGE),
    y: share(point.y, view.height - size.height - 2 * EDGE),
  };
}

const overlap = (a, b) => (
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
);

// The place nearest to `place` where the panel covers none of `kept`: where it is, or a corner. Null when none is free.
export function clearPlace(place, size, view, kept) {
  const corners = [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }]
    .sort((a, b) => Math.hypot(a.x - place.x, a.y - place.y) - Math.hypot(b.x - place.x, b.y - place.y));
  return [place, ...corners].find((candidate) => {
    const box = { ...pointOf(candidate, size, view), ...size };
    return !kept.some((rectangle) => overlap(box, rectangle));
  }) ?? null;
}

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
