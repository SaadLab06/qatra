// The shop page, in Arabic (/), French (/fr) and English (/en).

import { showCatalogue } from './catalogue.js';
import { showDelivery } from './delivery.js';
import { setHero } from './hero.js';
import { smallPhoto } from './page.js';
import { price, STRINGS } from './strings.js';

const { lang } = document.documentElement;
localStorage.setItem('qatra:lang', lang); // the order page, whose address names no language, follows it

const hero = document.querySelector('#hero');

// The lamps on the page, or none when they could not be loaded, which the visitor is told.
const lamps = showCatalogue(lang, (product) => openAssistant(product)).catch((error) => {
  console.error(error);
  const note = document.createElement('p');
  note.setAttribute('role', 'alert');
  note.textContent = STRINGS[lang].loadFailed;
  document.querySelector('.grid').replaceWith(note);
  return [];
});

// AI Connect is the largest script of the page, so it comes after the shop itself.
const assistant = lamps.then(async (shown) => {
  const { startAssistant } = await import('./assistant/index.js');
  return startAssistant({
    lang,
    hero,
    siteKey: document.querySelector('meta[name="tensorpass-site-key"]').content,
    lamps: shown.map(({ product, item }) => [
      product.id, { node: item, name: product.name[lang], price: price(product.price_dzd, lang), photo: smallPhoto(product.photo) },
    ]),
    delivery: document.querySelector('[data-delivery]'),
  });
});

async function openAssistant(product) {
  (await assistant)(product);
}

document.querySelector('[data-ask]').addEventListener('click', () => openAssistant());
setHero(hero);
showDelivery(lang).catch((error) => {
  console.error(error);
  const note = document.querySelector('.fare-days');
  note.setAttribute('role', 'alert');
  note.textContent = STRINGS[lang].faresFailed;
});
