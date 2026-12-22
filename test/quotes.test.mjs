import assert from 'node:assert/strict';
import test from 'node:test';
import { createOrderBook, METHODS, quote } from '../src/orders.mjs';
import { getProduct, PRODUCT_IDS } from '../src/products.mjs';
import { confirmKey, confirmTexts, createQuoteBook, LANGUAGES } from '../src/quotes.mjs';
import { WILAYAS } from '../src/wilayas.mjs';

const VISITOR = '3f0c8a52-6f0e-4a57-9d0b-2f1f7c1f6a11';
const OTHER = '9b1d6c1e-8a43-4a0e-b6a5-0d7c5b1f2e22';
const BASKET = { items: [{ product_id: 'casbah', quantity: 1 }, { product_id: 'goutte', quantity: 2 }], wilaya: 'Oran', method: 'home' };
const MINUTE = 60_000;

function setup(options) {
  const orders = createOrderBook(options);
  return { orders, confirm: orders.quoteFor(VISITOR, { ...BASKET, language: 'fr' }).confirm };
}

test('a quote comes with three texts a customer can read, in the language asked for', () => {
  const { orders, confirm } = setup();
  assert.deepEqual(confirm, { lamps: '2 × Goutte, 1 × Lanterne Casbah', delivery: 'Oran, à domicile', total: '39\u202f500 DA' });
  assert.deepEqual(orders.quoteFor(VISITOR, { ...BASKET, method: 'desk', language: 'ar' }).confirm, {
    lamps: '2 × قطرة، 1 × فانوس القصبة', delivery: 'وهران، من مكتب شركة التوصيل', total: '39250 دج',
  });
  assert.deepEqual(orders.quoteFor(VISITOR, { ...BASKET, language: 'en' }).confirm, {
    lamps: '2 × Drop, 1 × Casbah Lantern', delivery: 'Oran, delivered to your door', total: '39,500 DA',
  });
});

test('the order is the quote behind the texts, in any language', () => {
  const { orders, confirm } = setup();
  const order = orders.place(VISITOR, confirm);
  assert.deepEqual(order.items.map((item) => [item.product_id, item.quantity]), [['goutte', 2], ['casbah', 1]]);
  assert.deepEqual([order.total_dzd, order.wilaya.code, order.method], [39500, 31, 'home']);
  for (const language of ['ar', 'en']) {
    const { confirm: texts } = orders.quoteFor(VISITOR, { ...BASKET, language });
    assert.equal(orders.place(VISITOR, texts).ref, order.ref, language);
  }
});

test('an altered text is refused, and the model is told to quote again', () => {
  const { orders, confirm } = setup();
  const altered = [
    { total: '3\u202f500 DA' }, { total: '39 500' }, { total: 39500 }, { lamps: '1 × Goutte, 1 × Lanterne Casbah' },
    { lamps: '2 × Goutte' }, { lamps: '2 × Goutte, 1 × Lanterne Casbah, 1 × Nour' }, { delivery: 'Oran, au bureau du transporteur' },
    { delivery: 'Alger, à domicile' }, { lamps: '' },
  ];
  for (const change of altered) {
    assert.throws(() => orders.place(VISITOR, { ...confirm, ...change }), {
      code: 'unknown_quote', message: /Nothing was ordered.*Call quote_order again/,
    }, JSON.stringify(change));
  }
  const english = orders.quoteFor(VISITOR, { ...BASKET, language: 'en' }).confirm;
  for (const change of [{ total: '39,000 DA' }, { total: '39.500 DA' }, { delivery: 'Oran' }, { delivery: confirm.delivery }, { lamps: confirm.lamps }]) {
    assert.throws(() => orders.place(VISITOR, { ...english, ...change }), { code: 'unknown_quote' }, JSON.stringify(change));
  }
});

test('spaces, direction marks and Unicode composition may change on the way', () => {
  const { orders, confirm } = setup();
  const { ref } = orders.place(VISITOR, confirm);
  const copies = [
    { ...confirm, total: '39 500 DA' },
    { ...confirm, total: ' 39\u00a0500\u00a0DA\n' },
    { ...confirm, lamps: '2×Goutte,  1 × Lanterne\u00a0Casbah' },
    { ...confirm, delivery: confirm.delivery.normalize('NFD') },
    { lamps: `\u200f${confirm.lamps}\u200e`, delivery: `\u2067${confirm.delivery}\u2069`, total: `\u202a${confirm.total}\u202c` },
  ];
  for (const copy of copies) {
    assert.equal(orders.place(VISITOR, copy).ref, ref, JSON.stringify(copy));
  }
});

test('a quote lasts 30 minutes, and quoting again renews it', () => {
  let time = 0;
  const { orders, confirm } = setup({ now: () => time });
  time = 20 * MINUTE;
  orders.quoteFor(VISITOR, { ...BASKET, language: 'fr' });
  time = 50 * MINUTE - 1;
  assert.equal(orders.place(VISITOR, confirm).total_dzd, 39500);
  time = 50 * MINUTE;
  assert.throws(() => orders.place(VISITOR, confirm), { code: 'unknown_quote' });
});

test('a quote belongs to the visitor who asked for it', () => {
  const { orders, confirm } = setup();
  assert.throws(() => orders.place(OTHER, confirm), { code: 'unknown_quote' });
  assert.equal('confirm' in orders.quoteFor(null, { ...BASKET, language: 'fr' }), false);
});

test('the oldest quote leaves when the book is full', () => {
  const quotes = createQuoteBook({ maxQuotes: 2 });
  const [first, second, third] = [16, 31, 25].map((wilaya) => quotes.remember(VISITOR, quote({ ...BASKET, wilaya }), 'ar'));
  assert.throws(() => quotes.find(VISITOR, first), { code: 'unknown_quote' });
  assert.equal(quotes.find(VISITOR, second).wilaya.code, 31);
  assert.equal(quotes.find(VISITOR, third).wilaya.code, 25);
});

test('a price that changed since the quote stops the order', (t) => {
  const { orders, confirm } = setup();
  const lamp = getProduct('goutte');
  const { price_dzd: price } = lamp;
  t.after(() => { lamp.price_dzd = price; });
  lamp.price_dzd = price + 500;
  assert.throws(() => orders.place(VISITOR, confirm), { code: 'price_changed', message: /now 40500 DZD, no longer 39500/ });
});

test('two different baskets never share their three texts, in any language', () => {
  const baskets = WILAYAS.flatMap(({ code: wilaya }) => METHODS.map((method) => ({ ...BASKET, wilaya, method })));
  // Every pair of lamps, in quantities whose digits could run together.
  for (const first of PRODUCT_IDS) {
    for (const second of PRODUCT_IDS) {
      for (const quantity of [1, 10]) {
        const items = first === second ? [{ product_id: first, quantity }]
          : [{ product_id: first, quantity }, { product_id: second, quantity: 1 }];
        baskets.push({ ...BASKET, wilaya: 16, items });
      }
    }
  }
  const quotes = new Map(baskets.map((basket) => quote(basket)).map((quoted) => [JSON.stringify(quoted), quoted]));
  const keys = [...quotes.values()].flatMap((quoted) => LANGUAGES.map((language) => confirmKey(confirmTexts(quoted, language))));
  assert.equal(new Set(keys).size, quotes.size * LANGUAGES.length);
});
