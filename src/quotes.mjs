// What the customer approves. The chat's card shows the arguments of place_order as they are, so those arguments are
// three short texts a customer can read. This book remembers which quote each three texts stand for, and the order is
// made from that quote, never from what a model wrote.

import { ShopError } from './errors.mjs';

const MAX_QUOTES = 5000;
const QUOTE_LIFETIME_MS = 30 * 60_000;

const english = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const french = new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 });

const WORDS = {
  ar: {
    comma: '، ',
    method: { home: 'إلى باب المنزل', desk: 'من مكتب شركة التوصيل' },
    // Without a space between the thousands. A model may copy a no-break space as a plain one, and then a line that
    // runs right to left shows 29 700 as 700 29.
    total: (amount) => `${amount} دج`,
  },
  fr: {
    comma: ', ',
    method: { home: 'à domicile', desk: 'au bureau du transporteur' },
    total: (amount) => `${french.format(amount)} DA`,
  },
  en: {
    comma: ', ',
    method: { home: 'delivered to your door', desk: 'collection from the carrier’s office' },
    total: (amount) => `${english.format(amount)} DA`,
  },
};

export const LANGUAGES = Object.keys(WORDS);

// The three texts of a quote. They name every lamp, quantity, wilaya and method, so two baskets never share them.
export function confirmTexts({ items, wilaya, method, total_dzd: total }, language) {
  const words = WORDS[language];
  return {
    lamps: items.map(({ quantity, name }) => `${quantity} × ${name[language]}`).join(words.comma),
    delivery: `${wilaya[language]}${words.comma}${words.method[method]}`,
    total: words.total(total),
  };
}

// The texts as one key. Models change what the eye cannot see: how an accent is encoded, which space is used, and
// the marks that set a direction. Those differences do not count, and any other does.
const readable = (text) => String(text).normalize('NFC').replace(/[\s\p{Cf}]+/gu, '');

export function confirmKey({ lamps, delivery, total }) {
  return JSON.stringify([lamps, delivery, total].map(readable));
}

export function createQuoteBook({ now = Date.now, maxQuotes = MAX_QUOTES } = {}) {
  // By visitor and texts, oldest first.
  const quotes = new Map();
  const keyOf = (visitor, texts) => `${visitor} ${confirmKey(texts)}`;

  // Keeps the quote for this visitor and returns its three texts.
  function remember(visitor, quoted, language) {
    const texts = confirmTexts(quoted, language);
    const key = keyOf(visitor, texts);
    quotes.delete(key); // quoted again, it becomes the newest
    if (quotes.size >= maxQuotes) {
      quotes.delete(quotes.keys().next().value);
    }
    quotes.set(key, { quoted, expiresAt: now() + QUOTE_LIFETIME_MS });
    return texts;
  }

  // The quote this visitor was given with these three texts.
  function find(visitor, texts) {
    const found = quotes.get(keyOf(visitor, texts));
    if (!found || found.expiresAt <= now()) {
      throw new ShopError('unknown_quote', 'Nothing was ordered: these texts are not a quote this customer received in the last 30 minutes. Call quote_order again, tell the customer the total, then copy lamps, delivery and total from its confirm unchanged.');
    }
    return found.quoted;
  }

  return { remember, find };
}
