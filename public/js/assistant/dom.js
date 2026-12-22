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
  ask: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7.8a2.5 2.5 0 0 1-2.5 2.5H8.6L4 20.6z',
  past: 'M3.3 12a8.7 8.7 0 1 0 2.7-6.3L3.3 8.3M3.3 3.7v4.6h4.6M12 7.3V12l3.3 1.9',
  fresh: 'M12.5 20.3h8M15.7 4.5a2.2 2.2 0 0 1 3.1 3.1L7.5 18.9l-4.1 1.1 1.1-4.1z',
  close: 'M5.8 5.8l12.4 12.4M18.2 5.8L5.8 18.2',
  go: 'M4.8 12h14.4M13 5.8l6.2 6.2-6.2 6.2',
  back: 'M14.8 6l-6 6 6 6',
  fold: 'M6 9.2l6 6 6-6',
  latest: 'M12 4.8v14.4M5.8 13l6.2 6.2 6.2-6.2',
  send: 'M12 19.2V4.8M5.8 11L12 4.8l6.2 6.2',
  stop: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  remove: 'M4 6.7h16M9 6.7V4.5h6v2.2M6.3 6.7l.8 13h9.8l.8-13M10 10.8v5M14 10.8v5',
};
const SVG = 'http://www.w3.org/2000/svg';

export function icon(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('as-icon', `as-icon-${name}`);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', SHAPES[name]);
  svg.append(path);
  return svg;
}

// A round button with an icon alone.
export const iconButton = (name, label, act) => (
  el('button', { class: 'as-round', type: 'button', 'aria-label': label, title: label, onclick: act }, icon(name))
);

// A way on: a row of words with an arrow. `kind` is as-ask for a question to try, as-go for somewhere to go. A row is
// `{ label, act }`, or `{ label, href }` with `away` for another site.
export const row = ({ label, act, href, away }, kind) => {
  const inside = [el('span', {}, label), icon('go')];
  return href
    ? el('a', { class: `as-row g2-box ${kind}`, href, target: away ? '_blank' : null, rel: away ? 'noopener' : null, onclick: act }, ...inside)
    : el('button', { class: `as-row g2-box ${kind}`, type: 'button', onclick: act }, ...inside);
};
export const rows = (ways, kind) => el('ul', { class: 'as-rows' }, ...ways.map((way) => el('li', {}, row(way, kind))));
