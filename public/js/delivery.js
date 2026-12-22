// The price and the delay of a delivery, for the wilaya and the method chosen. The field is a combobox that shows at
// most six matches, so its list never needs to scroll.

import { element, priceNode } from './page.js';
import { STRINGS } from './strings.js';

const SHOWN = 6;
const FIRST = [16, 31, 25, 23, 9, 19]; // Algiers, Oran, Constantine, Annaba, Blida, Sétif: shown before any typing
const ARTICLE = /^(?:ال|el )/;

// One plain form for every script: no accents, no hamza, ه for ة, ي for ى.
const plain = (text) => text.normalize('NFKD').replace(/[\p{M}ـ]/gu, '').toLowerCase()
  .replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[’'-]/g, ' ').trim();

// The wilayas a text finds: by number, or those whose name starts with it, then those that hold it.
function matches(wilayas, text) {
  const query = plain(text);
  if (!query) {
    return FIRST.map((code) => wilayas.find((wilaya) => wilaya.code === code)).filter(Boolean);
  }
  if (/^\d+$/.test(query)) {
    return wilayas.filter(({ code }) => String(code).startsWith(String(Number(query)))).slice(0, SHOWN);
  }
  const rank = ({ ar, fr, en }) => {
    const names = [ar, fr, en].map(plain);
    if (names.some((name) => name.startsWith(query) || name.replace(ARTICLE, '').startsWith(query))) return 0;
    return names.some((name) => name.includes(query)) ? 1 : 2;
  };
  return wilayas.map((wilaya) => ({ wilaya, order: rank(wilaya) })).filter(({ order }) => order < 2)
    .sort((a, b) => a.order - b.order).slice(0, SHOWN).map(({ wilaya }) => wilaya);
}

export async function showDelivery(lang) {
  const words = STRINGS[lang];
  const form = document.querySelector('[data-delivery]');
  const input = form.querySelector('[role="combobox"]');
  const list = form.querySelector('[role="listbox"]');
  const { wilayas } = await (await fetch('/api/wilayas')).json();
  let chosen = null;
  let found = [];
  let active = -1;

  const showFare = () => {
    const method = new FormData(form).get('method');
    form.querySelector('.fare-price').replaceChildren(priceNode(chosen[`${method}_dzd`], lang));
    form.querySelector('.fare-days').textContent = words.days(chosen.days);
  };
  const close = () => {
    list.hidden = true;
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };
  const choose = (wilaya) => {
    chosen = wilaya;
    input.value = wilaya[lang];
    close();
    showFare();
  };
  const mark = (index) => {
    active = index;
    [...list.children].forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
    if (found[index]) {
      input.setAttribute('aria-activedescendant', `wilaya-${found[index].code}`);
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  };
  const optionOf = (wilaya) => {
    const code = element('span', {}, String(wilaya.code).padStart(2, '0'));
    const option = element('li', { id: `wilaya-${wilaya.code}`, role: 'option' }, wilaya[lang], code);
    // Without this the field loses the focus, and closes the list, before the click.
    option.addEventListener('pointerdown', (event) => event.preventDefault());
    option.addEventListener('click', () => choose(wilaya));
    return option;
  };
  const open = (text) => {
    found = matches(wilayas, text);
    list.replaceChildren(...found.map(optionOf));
    if (!found.length) {
      list.append(element('li', { className: 'none', role: 'option', ariaDisabled: 'true' }, words.noWilaya));
    }
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    mark(text && found.length ? 0 : -1);
  };

  input.addEventListener('focus', () => input.select());
  input.addEventListener('click', () => list.hidden && open(''));
  input.addEventListener('input', () => open(input.value));
  input.addEventListener('blur', () => {
    close();
    input.value = chosen[lang];
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) {
        open('');
      }
      if (found.length) {
        const last = found.length - 1;
        mark(event.key === 'ArrowDown' ? (active === last ? 0 : active + 1) : (active <= 0 ? last : active - 1));
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (found[active]) {
        choose(found[active]);
      }
    } else if (event.key === 'Escape' && !list.hidden) {
      input.value = chosen[lang];
      close();
    }
  });
  form.addEventListener('change', (event) => event.target.name === 'method' && showFare());
  form.addEventListener('submit', (event) => event.preventDefault());

  choose(wilayas.find(({ code }) => code === FIRST[0]));
}
