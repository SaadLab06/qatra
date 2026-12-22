// Builds elements. Text always goes in as text, so nothing a model or a tool wrote is ever read as markup.

export function el(name, props = {}, ...children) {
  const node = document.createElement(name);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) {
      node.addEventListener(key.slice(2), value);
    } else if (value === true) {
      node.setAttribute(key, '');
    } else if (value !== false && value !== null && value !== undefined) {
      node.setAttribute(key, value);
    }
  }
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

const SHAPES = {
  drop: 'M12 3.2C12 8.4 5.6 11 5.6 15.4a6.4 6.4 0 0 0 12.8 0C18.4 11 12 8.4 12 3.2Z',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  clear: 'M5 7.5h14M9.5 7.5V5h5v2.5M7 7.5l.8 11.5h8.4L17 7.5',
  side: 'M4.5 8.5h14M15 5l3.5 3.5L15 12M19.5 15.5h-14M9 12l-3.5 3.5L9 19',
  send: 'M12 19V5.5M6 11.5l6-6 6 6',
  stop: 'M8 8h8v8H8z',
  tick: 'M6.5 12.5l3.6 3.6 7.4-8',
};
const SVG = 'http://www.w3.org/2000/svg';

export function icon(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('as-icon', `as-icon-${name}`);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', SHAPES[name]);
  path.setAttribute('pathLength', '1'); // so the tick can draw itself, whatever its length
  svg.append(path);
  return svg;
}
