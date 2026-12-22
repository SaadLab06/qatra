// The two things every script of the shop builds: an element, and a price.

import { price, STRINGS } from './strings.js';

export function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// The amount keeps its own direction, so an Arabic line cannot reorder its digits or a quantity beside it.
export function priceNode(amount, lang) {
  const { currency } = STRINGS[lang];
  const digits = price(amount, lang).replace(`\u00a0${currency}`, '');
  const node = document.createDocumentFragment();
  node.append(element('bdi', { dir: 'ltr' }, digits), `\u00a0${currency}`);
  return node;
}

// A photograph in the size the screen needs: each lamp has one of 720px and one of 360px.
export const smallPhoto = (photo) => photo.replace(/\.webp$/, '-360.webp');
