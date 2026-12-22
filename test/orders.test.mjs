import assert from 'node:assert/strict';
import test from 'node:test';
import { normalisePhone } from '../src/contact.mjs';
import { createLimiter } from '../src/limits.mjs';
import { createOrderBook, quote, readVisitor } from '../src/orders.mjs';

const VISITOR = '3f0c8a52-6f0e-4a57-9d0b-2f1f7c1f6a11';
const OTHER = '9b1d6c1e-8a43-4a0e-b6a5-0d7c5b1f2e22';
const BASKET = { items: [{ product_id: 'goutte', quantity: 2 }, { product_id: 'casbah', quantity: 1 }], wilaya: 'Oran', method: 'home' };
const TOTAL = 2 * 14500 + 9800 + 700;
const CONTACT = { name: 'زبون تجريبي', phone: '0551 23 45 67' };

// Quotes a basket and orders it with the three texts of the quote, as the chat does.
const order = (orders, visitor, basket = BASKET) => (
  orders.place(visitor, orders.quoteFor(visitor, { ...basket, language: 'fr' }).confirm));

test('a quote adds the lamps and the delivery', () => {
  const quoted = quote(BASKET);
  assert.equal(quoted.subtotal_dzd, 38800);
  assert.equal(quoted.delivery_dzd, 700);
  assert.equal(quoted.total_dzd, TOTAL);
  assert.deepEqual(quoted.wilaya, { code: 31, ar: 'وهران', fr: 'Oran', en: 'Oran' });
  assert.equal(quote({ ...BASKET, method: 'desk' }).total_dzd, 38800 + 450);
  assert.equal(quote({ ...BASKET, wilaya: 11 }).delivery_dzd, 1400);
});

test('two entries of one lamp are one line, and together stay under the limit', () => {
  const twice = (quantity) => ({ ...BASKET, items: [{ product_id: 'nour', quantity }, { product_id: 'nour', quantity }] });
  assert.deepEqual(quote(twice(2)).items.map((item) => [item.quantity, item.line_total_dzd]), [[4, 48000]]);
  assert.throws(() => quote(twice(6)), /adds up to 12/);
});

test('a basket that breaks the schema is refused with the reason', () => {
  const cases = [
    [{ ...BASKET, items: [] }, /items must be a list of 1 to 8/],
    [{ ...BASKET, items: [{ product_id: 'lustre', quantity: 1 }] }, /product_id must be one of: goutte/],
    [{ ...BASKET, items: [{ product_id: 'nour', quantity: 1.5 }] }, /items\[0\]\.quantity must be a whole number/],
    [{ ...BASKET, items: [{ product_id: 'nour', quantity: -1 }] }, /quantity must be a whole number/],
    [{ ...BASKET, items: [{ product_id: 'nour', quantity: 1, price_dzd: 1 }] }, /price_dzd is not an argument/],
    [{ ...BASKET, method: 'drone' }, /method must be one of: home, desk/],
    [{ ...BASKET, total_dzd: 1 }, /total_dzd is not an argument/],
    [{ items: BASKET.items, method: 'home' }, /wilaya is required/],
    [null, /must be a JSON object/],
  ];
  for (const [basket, message] of cases) {
    assert.throws(() => quote(basket), message);
  }
});

test('a new order has a reference, a page and waits for a name and a phone', () => {
  const placed = order(createOrderBook(), VISITOR);
  assert.match(placed.ref, /^QT-[2-9A-HJKMNP-Z]{6}$/);
  assert.equal(placed.order_url, `/order/${placed.ref}`);
  assert.equal(placed.status, 'awaiting_contact');
  assert.equal(placed.total_dzd, TOTAL);
});

test('a lamp that is out of stock is not ordered', () => {
  const basket = { items: [{ product_id: 'najma', quantity: 1 }], wilaya: '16', method: 'desk' };
  assert.throws(() => order(createOrderBook(), VISITOR, basket), { code: 'out_of_stock' });
});

test('the same order again within a minute gives the first one', () => {
  let time = 1_000_000;
  const orders = createOrderBook({ now: () => time });
  const first = order(orders, VISITOR);
  time += 59_000;
  const again = order(orders, VISITOR, { ...BASKET, wilaya: 'وهران', items: [...BASKET.items].reverse() });
  assert.equal(again.ref, first.ref);
  assert.equal(again.repeated, true);
  assert.notEqual(order(orders, OTHER).ref, first.ref);
  time += 1000;
  assert.notEqual(order(orders, VISITOR).ref, first.ref);
});

test('a visitor reads and confirms only their own orders', () => {
  const orders = createOrderBook();
  const { ref } = order(orders, VISITOR);
  assert.equal(orders.read(ref.toLowerCase(), VISITOR).ref, ref);
  for (const visitor of [OTHER, null, undefined, '']) {
    assert.throws(() => orders.read(ref, visitor), { code: 'unknown_order', status: 404 });
    assert.throws(() => orders.confirm(ref, visitor, CONTACT), { code: 'unknown_order' });
  }
});

test('an order is confirmed by a name and a phone, which it never gives back', () => {
  const orders = createOrderBook();
  const { ref } = order(orders, VISITOR);
  assert.throws(() => orders.confirm(ref, VISITOR, { ...CONTACT, name: ' ' }), { code: 'invalid_name' });
  assert.throws(() => orders.confirm(ref, VISITOR, { ...CONTACT, phone: '021 23 45 67' }), { code: 'invalid_phone' });
  assert.equal(orders.read(ref, VISITOR).status, 'awaiting_contact');
  const confirmed = orders.confirm(ref, VISITOR, CONTACT);
  assert.equal(confirmed.status, 'confirmed');
  assert.doesNotMatch(JSON.stringify([confirmed, orders.read(ref, VISITOR)]), /551234567|زبون|3f0c8a52/);
});

test('orders expire after a day, and the oldest leaves when the book is full', () => {
  let time = 0;
  const orders = createOrderBook({ now: () => time, maxOrders: 2 });
  const [first, second, third] = ['16', '31', '25'].map((wilaya) => order(orders, VISITOR, { ...BASKET, wilaya }).ref);
  assert.throws(() => orders.read(first, VISITOR), { code: 'unknown_order' });
  assert.equal(orders.read(second, VISITOR).ref, second);
  time += 24 * 60 * 60_000;
  assert.throws(() => orders.read(third, VISITOR), { code: 'unknown_order' });
});

test('an Algerian mobile number is read however it is written', () => {
  const inputs = [
    '0551234567', '0551 23 45 67', '05.51.23.45.67', '+213551234567', '+213 551 23 45 67', '00213 551-23-45-67',
    '+213 (0)551 23 45 67', '٠٥٥١٢٣٤٥٦٧', '٠٥٥١ ٢٣ ٤٥ ٦٧', '\u200e+213 551234567\u200f',
  ];
  for (const input of inputs) {
    assert.equal(normalisePhone(input), '+213551234567', input);
  }
  assert.equal(normalisePhone('0661234567'), '+213661234567');
  assert.equal(normalisePhone('0771234567'), '+213771234567');
});

test('what is no Algerian mobile number is refused', () => {
  const inputs = [
    '', '021234567', '0451234567', '055123456', '05512345678', '551234567', '+33612345678', '0551234567x', 551234567, null,
  ];
  for (const input of inputs) {
    assert.equal(normalisePhone(input), null, String(input));
  }
});

test('a visitor id is a UUID', () => {
  assert.equal(readVisitor(VISITOR.toUpperCase()), VISITOR);
  for (const value of ['', '1', `${VISITOR}0`, null, undefined, 5]) {
    assert.equal(readVisitor(value), null);
  }
});

test('the limiter counts each address on its own and starts again after its window', () => {
  let time = 0;
  const take = createLimiter({ limit: 2, windowMs: 1000, now: () => time });
  assert.deepEqual([take('a'), take('a'), take('a'), take('b')], [0, 0, 1, 0]);
  time = 1000;
  assert.equal(take('a'), 0);
});
