// The lamps of /api/products as cards. A click on one opens the assistant about it.

import { element, priceNode, smallPhoto } from './page.js';
import { STRINGS } from './strings.js';

function cardOf(product, lang, onAsk) {
  const words = STRINGS[lang];
  const name = product.name[lang];
  const photo = element('img', {
    loading: 'lazy', // before src, or the browser starts at once
    decoding: 'async',
    width: 720,
    height: 900,
    sizes: '(max-width: 999px) 50vw, 25vw',
    srcset: `${smallPhoto(product.photo)} 360w, ${product.photo} 720w`,
    src: product.photo,
    alt: `${product.kind[lang]}${words.comma}${product.colour[lang]}`,
  });
  const card = element(
    'button',
    { type: 'button', className: 'card' },
    element('span', { className: 'photo g2' }, photo),
    element('span', { className: 'name' }, name),
    element('span', { className: 'price' }, priceNode(product.price_dzd, lang)),
    element('span', { className: 'more' }, product.in_stock ? words.size(product.height_cm, product.width_cm) : words.soldOut),
    element('span', { className: 'hidden' }, words.askAbout(name)),
  );
  card.addEventListener('click', () => onAsk(product));
  return element('li', {}, card);
}

// Returns each product with the element that shows it.
export async function showCatalogue(lang, onAsk) {
  const response = await fetch('/api/products');
  if (!response.ok) {
    throw new Error(`/api/products answered ${response.status}`);
  }
  const { products } = await response.json();
  const shown = products.map((product) => ({ product, item: cardOf(product, lang, onAsk) }));
  document.querySelector('.grid').replaceChildren(...shown.map(({ item }) => item));
  document.querySelector('.lamps-head small').textContent = `(${products.length})`;
  return shown;
}
