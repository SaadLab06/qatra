// Amounts written the way the page writes its prices, whoever wrote them: the server, or a model that puts a comma, a
// plain space or nothing between the thousands. Only what is shown changes. An order keeps the words of its quote.

import { price } from '../strings.js';

// An amount with its currency, or a number grouped by spaces that is not the tail of a longer one, such as a phone.
const CURRENCY = 'DA|DZD|دج|د\\.ج|dinars?|دينار';
const AMOUNT = new RegExp(
  `(?<![\\d.,])(?:([1-9]\\d{0,2}(?:[ \\u00a0\\u202f.,]\\d{3})+|\\d+)\\s?(${CURRENCY})(?!\\p{L})|(?<!\\d )([1-9]\\d{0,2}(?:[ \\u00a0\\u202f]\\d{3})+)(?![\\d.,]\\d))`,
  'gu',
);

// price() puts its digits before a no-break space and the page's currency. The currency of the text stays: an answer
// may be in another language than the page. With no-break spaces an amount holds on one line, and in a line that runs
// right to left its groups of digits stay in order.
export const withPageAmounts = (text, lang) => text.replace(AMOUNT, (match, priced, currency, bare) => {
  const [digits] = price(Number((priced ?? bare).replace(/\D/g, '')), lang).split('\u00a0');
  return currency ? `${digits}\u00a0${currency}` : digits;
});
