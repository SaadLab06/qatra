// The card of an order: a receipt made of the very words place_order was called with, which are the words the server
// matches with its quote. Only the spacing of the total is the page's. The visitor approves or declines it, and it
// then says what happened.

import { withPageAmounts } from './amounts.js';
import { el, icon } from './dom.js';

const PARTS = ['lamps', 'delivery', 'total'];
const isComplete = (receipt) => PARTS.every((part) => typeof receipt?.[part] === 'string' && receipt[part].trim());

// The lamps come as "2 × Goutte, 1 × Nour", which reads better as lines, and the total takes the page's spacing.
const linesOf = {
  lamps: (text) => text.split(/[,،]\s*/),
  delivery: (text) => [text],
  total: (text, lang) => [withPageAmounts(text, lang)],
};

const listOf = (receipt, words, lang) => el('dl', { class: 'as-lines' }, ...PARTS.map((part) => (
  el('div', { class: `as-line-${part}` },
    el('dt', {}, words[part]),
    ...linesOf[part](receipt[part], lang).map((line) => el('dd', {}, el('bdi', {}, line))))
)));

const choices = (card, words, able = true) => el('div', { class: 'as-choices' },
  el('button', { class: 'as-main', type: 'button', disabled: !able, onclick: card.approve }, words.approve),
  el('button', { class: 'as-second', type: 'button', onclick: card.decline }, words.decline));

// `card` is there while the order waits for the visitor. `again` says an earlier one has an unknown outcome.
export function drawOrder({ receipt, outcome, address }, words, lang, { card, again } = {}) {
  if (card) {
    const complete = isComplete(receipt);
    return el('section', { class: 'as-receipt', 'aria-label': words.title },
      el('h3', {}, words.title),
      complete ? listOf(receipt, words, lang) : el('p', { class: 'as-warning' }, words.incomplete),
      again ? el('p', { class: 'as-warning' }, words.again) : null,
      el('p', { class: 'as-next' }, words.next),
      choices(card, words, complete));
  }
  if (outcome === 'placed') {
    return el('section', { class: 'as-receipt as-placed' },
      el('p', { class: 'as-outcome' }, icon('tick'), words.placed),
      isComplete(receipt) ? listOf(receipt, words, lang) : null,
      el('a', { class: 'as-main', href: address }, words.open));
  }
  return el('p', { class: `as-note as-${outcome}` }, words[outcome]);
}

// Any other call the SDK asks about: a reading tool the model said would change something.
export const drawAllow = (card, action, words) => el('section', { class: 'as-receipt' },
  el('p', { class: 'as-next' }, words.allow(action)),
  choices(card, words.receipt));
