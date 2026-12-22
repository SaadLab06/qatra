// Quotes and orders. Orders live in this process's memory, up to a cap and for a day: a real shop keeps them in a
// database.

import { randomInt } from 'node:crypto';
import { readContact } from './contact.mjs';
import { ShopError } from './errors.mjs';
import { getProduct, PRODUCT_IDS } from './products.mjs';
import { createQuoteBook } from './quotes.mjs';
import { validate } from './validate.mjs';
import { findWilaya } from './wilayas.mjs';

const MAX_QUANTITY = 10;
const MAX_LINES = 8;
const MAX_ORDERS = 1000;
const ORDER_LIFETIME_MS = 24 * 60 * 60_000;
const REPEAT_WINDOW_MS = 60_000;
// Without 0, O, 1, I and L, which are hard to tell apart when read aloud or copied by hand.
const REF_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const REF_LENGTH = 6;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const METHODS = ['home', 'desk'];

export const WILAYA_SCHEMA = {
  type: 'string',
  maxLength: 60,
  description: 'The wilaya to deliver to: its code from 1 to 58, or its name in Arabic, French or English, such as "31", "وهران" or "Oran".',
};

export const METHOD_SCHEMA = {
  type: 'string',
  enum: METHODS,
  description: 'home delivers to the door. desk is cheaper: the customer collects the parcel at the carrier\'s office in the wilaya.',
};

export const QUOTE_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      minItems: 1,
      maxItems: MAX_LINES,
      description: 'The lamps to order, one entry per product.',
      items: {
        type: 'object',
        properties: {
          product_id: { type: 'string', enum: PRODUCT_IDS, description: 'The id of the lamp, as search_products gives it.' },
          quantity: { type: 'integer', minimum: 1, maximum: MAX_QUANTITY, description: `How many of this lamp, from 1 to ${MAX_QUANTITY}.` },
        },
        required: ['product_id', 'quantity'],
        additionalProperties: false,
      },
    },
    wilaya: WILAYA_SCHEMA,
    method: METHOD_SCHEMA,
  },
  required: ['items', 'wilaya', 'method'],
  additionalProperties: false,
};

// One line per product, in the catalogue's order, so the same basket written in two ways is the same order.
function mergeItems(items) {
  const quantities = new Map();
  for (const { product_id: id, quantity } of items) {
    quantities.set(id, (quantities.get(id) ?? 0) + quantity);
  }
  return PRODUCT_IDS.filter((id) => quantities.has(id)).map((id) => ({ id, quantity: quantities.get(id) }));
}

// Prices a basket. Every amount is a whole number of dinars.
export function quote(input) {
  validate(QUOTE_SCHEMA, input);
  const items = mergeItems(input.items).map(({ id, quantity }) => {
    if (quantity > MAX_QUANTITY) {
      throw new ShopError('invalid_arguments', `The most of one lamp in an order is ${MAX_QUANTITY}, and ${id} adds up to ${quantity}.`);
    }
    const { name, price_dzd: price, in_stock: inStock } = getProduct(id);
    return { product_id: id, name, quantity, unit_price_dzd: price, line_total_dzd: price * quantity, in_stock: inStock };
  });
  const { code, ar, fr, en, home_dzd: home, desk_dzd: desk, days } = findWilaya(input.wilaya);
  const subtotal = items.reduce((sum, item) => sum + item.line_total_dzd, 0);
  const delivery = input.method === 'home' ? home : desk;
  return {
    items,
    subtotal_dzd: subtotal,
    delivery_dzd: delivery,
    total_dzd: subtotal + delivery,
    wilaya: { code, ar, fr, en },
    method: input.method,
    days,
  };
}

// The visitor's id a page sent, or null when it is not a UUID. A page makes one at random per tab. Knowing it is
// what gives access to the tab's orders, so it has to be impossible to guess.
export function readVisitor(value) {
  return typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;
}

function createRef() {
  return `QT-${Array.from({ length: REF_LENGTH }, () => REF_ALPHABET[randomInt(REF_ALPHABET.length)]).join('')}`;
}

// What a page or a model may read of an order: neither the visitor's id nor the name and phone.
function publicOrder({ ref, status, createdAt, quoted }) {
  return { ref, status, created_at: new Date(createdAt).toISOString(), order_url: `/order/${ref}`, ...quoted };
}

export function createOrderBook({ now = Date.now, maxOrders = MAX_ORDERS } = {}) {
  const quotes = createQuoteBook({ now });
  // By ref, oldest first.
  const orders = new Map();

  function dropExpired() {
    for (const [ref, order] of orders) {
      if (now() - order.createdAt < ORDER_LIFETIME_MS) {
        return;
      }
      orders.delete(ref);
    }
  }

  // The order of this visitor. Someone else's order reads exactly like one that does not exist.
  function find(ref, visitor) {
    dropExpired();
    const order = orders.get(String(ref).trim().toUpperCase());
    if (!order || !visitor || order.visitor !== visitor) {
      throw new ShopError('unknown_order', `There is no order "${ref}" for this visitor. Check the reference, which looks like QT-7K4M9P.`, 404);
    }
    return order;
  }

  // A quote for the chat. A visitor also gets `confirm`, the three texts that place_order takes. Without a visitor
  // there is nobody to order for, so there are only the numbers.
  function quoteFor(visitor, { language, ...basket }) {
    const quoted = quote(basket);
    return visitor ? { ...quoted, confirm: quotes.remember(visitor, quoted, language) } : quoted;
  }

  // Orders the quote behind the three texts the customer approved. The stock and the prices may have changed since,
  // so both are read again.
  function place(visitor, texts) {
    const approved = quotes.find(visitor, texts);
    const quoted = quote({
      items: approved.items.map(({ product_id, quantity }) => ({ product_id, quantity })),
      wilaya: approved.wilaya.code,
      method: approved.method,
    });
    const missing = quoted.items.filter((item) => !item.in_stock).map((item) => item.product_id);
    if (missing.length) {
      throw new ShopError('out_of_stock', `Out of stock: ${missing.join(', ')}. Nothing was ordered. Offer another lamp, or call quote_order without it.`);
    }
    if (quoted.total_dzd !== approved.total_dzd) {
      throw new ShopError('price_changed', `Nothing was ordered: the total is now ${quoted.total_dzd} DZD, no longer ${approved.total_dzd}. Call quote_order again and tell the customer the new total.`);
    }
    dropExpired();
    // A chat that lost the answer, or a second click, asks for the same order again.
    const basketKey = JSON.stringify(quoted);
    const first = [...orders.values()].find((order) => order.visitor === visitor
      && order.basketKey === basketKey && now() - order.createdAt < REPEAT_WINDOW_MS);
    if (first) {
      return { ...publicOrder(first), repeated: true };
    }
    if (orders.size >= maxOrders) {
      orders.delete(orders.keys().next().value);
    }
    let ref = createRef();
    while (orders.has(ref)) {
      ref = createRef();
    }
    const order = { ref, visitor, status: 'awaiting_contact', createdAt: now(), quoted, basketKey };
    orders.set(ref, order);
    return { ...publicOrder(order), repeated: false };
  }

  function read(ref, visitor) {
    return publicOrder(find(ref, visitor));
  }

  // Confirms the order with the name and phone of the order page. Sent again, they replace the first ones.
  function confirm(ref, visitor, contact) {
    const order = find(ref, visitor);
    order.contact = readContact(contact);
    order.status = 'confirmed';
    return publicOrder(order);
  }

  return { quoteFor, place, read, confirm };
}
