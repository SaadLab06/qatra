// The shop's MCP tools. A model reads only their names, descriptions and schemas, so everything it needs is there.

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { ShopError } from './errors.mjs';
import { METHOD_SCHEMA, METHODS, QUOTE_SCHEMA, WILAYA_SCHEMA } from './orders.mjs';
import { getProduct, HIGHEST_PRICE, PRODUCT_IDS, PRODUCT_TYPES, searchProducts } from './products.mjs';
import { LANGUAGES } from './quotes.mjs';
import { validate } from './validate.mjs';
import { findWilaya } from './wilayas.mjs';

const MOST_EXPENSIVE_ORDER = 10_000_000;

const READS = { readOnlyHint: true, openWorldHint: false };

// The visitor's id comes from the address of the MCP endpoint, which the page sets, and never from the model.
function visitorOf({ visitor }) {
  if (!visitor) {
    throw new ShopError('no_visitor', 'This connection has no visitor id, so it can neither place nor read orders. Tell the customer to order from the chat on the shop\'s own page.');
  }
  return visitor;
}

const TOOLS = [
  {
    name: 'search_products',
    title: 'Search the lamps',
    description: `Find lamps in the shop. With no arguments it returns the whole catalogue, which has ${PRODUCT_IDS.length} lamps. Send only the filters the customer asked for: each one narrows the results. Prices are in Algerian dinars (DZD) and sizes in centimetres. in_stock false means the lamp cannot be ordered now.`,
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          maxLength: 100,
          description: 'Words for a name, a colour, a room or a material, in Arabic, French or English, such as "green desk", "ambre" or "غرفة الجلوس". Leave it out to see every lamp.',
        },
        type: {
          type: 'string',
          enum: PRODUCT_TYPES,
          description: 'The kind of lamp: pendant hangs from the ceiling, lantern is carried by its handle and stands anywhere, table stands on a table, wall is fixed to a wall. Leave it out for any kind.',
        },
        max_price_dzd: {
          type: 'integer',
          minimum: 1,
          maximum: MOST_EXPENSIVE_ORDER,
          description: `The most the customer wants to pay for one lamp, in DZD, without delivery. The most expensive lamp costs ${HIGHEST_PRICE}. Leave it out for any price.`,
        },
        in_stock_only: { type: 'boolean', description: 'true leaves out the lamps that are out of stock. Leave it out to see them too.' },
      },
      additionalProperties: false,
    },
    annotations: READS,
    run(args) {
      const products = searchProducts(args);
      return products.length ? { products } : {
        products,
        message: `No lamp matches. The types are: ${PRODUCT_TYPES.join(', ')}. Remove a filter or use other words, or call search_products with no arguments to see all the lamps.`,
      };
    },
  },
  {
    name: 'get_product',
    title: 'Read one lamp',
    description: 'Read one lamp by its id: name and description in Arabic, French and English, price in DZD, height and width in centimetres, colour, room and stock.',
    inputSchema: {
      type: 'object',
      properties: {
        product_id: { type: 'string', enum: PRODUCT_IDS, description: 'The id of the lamp, as search_products gives it.' },
      },
      required: ['product_id'],
      additionalProperties: false,
    },
    annotations: READS,
    run: ({ product_id: id }) => getProduct(id),
  },
  {
    name: 'delivery_price',
    title: 'Price a delivery',
    description: 'Read the price of a delivery to a wilaya of Algeria in DZD, and the longest delay in working days. The price is per order, whatever the number of lamps. When the name is unknown or fits several wilayas, the error lists the closest ones: ask the customer which one they mean.',
    inputSchema: {
      type: 'object',
      properties: {
        wilaya: WILAYA_SCHEMA,
        method: { ...METHOD_SCHEMA, description: `${METHOD_SCHEMA.description} Leave it out to get both prices.` },
      },
      required: ['wilaya'],
      additionalProperties: false,
    },
    annotations: READS,
    run({ wilaya, method }) {
      const { code, ar, fr, en, days, ...rates } = findWilaya(wilaya);
      const methods = method ? [method] : METHODS;
      return {
        wilaya: { code, ar, fr, en },
        prices: methods.map((name) => ({ method: name, delivery_dzd: rates[`${name}_dzd`] })),
        days,
      };
    },
  },
  {
    name: 'quote_order',
    title: 'Work out a total',
    description: 'Work out the exact total of an order in DZD, lamps and delivery, without placing it. Call it before place_order, and again when anything in the order changes, then tell the customer the total. Its confirm holds the three texts that place_order takes, good for 30 minutes.',
    inputSchema: {
      ...QUOTE_SCHEMA,
      properties: {
        ...QUOTE_SCHEMA.properties,
        language: {
          type: 'string',
          enum: LANGUAGES,
          description: 'The language of the confirm texts, which the customer reads: ar, fr or en, the one they write in. For any other language, the one of the three they are most likely to read.',
        },
      },
      required: [...QUOTE_SCHEMA.required, 'language'],
    },
    annotations: READS,
    run: (args, { orders, visitor }) => orders.quoteFor(visitor, args),
  },
  {
    name: 'place_order',
    title: 'Place an order',
    description: 'Place the order that quote_order priced, once the customer agreed to its total. Copy the three texts of its confirm unchanged: the customer reads them on a card and approves or declines, and the shop orders exactly that quote. It returns the reference and order_url, a page of the shop. Give the customer that link: they type their name and phone number there, and the order is confirmed only then. Never ask for a name, a phone number or an address in the chat.',
    inputSchema: {
      type: 'object',
      properties: {
        lamps: { type: 'string', maxLength: 400, description: 'confirm.lamps of quote_order, copied character for character.' },
        delivery: { type: 'string', maxLength: 120, description: 'confirm.delivery of quote_order, copied character for character.' },
        total: { type: 'string', maxLength: 40, description: 'confirm.total of quote_order, copied character for character.' },
      },
      required: ['lamps', 'delivery', 'total'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    run(args, context) {
      const visitor = visitorOf(context);
      context.countWrite();
      const { repeated, ...order } = context.orders.place(visitor, args);
      return {
        ...order,
        next_step: `${repeated ? 'This same order was placed less than a minute ago, so no second one was created. ' : ''}Give the customer the link order_url to enter their name and phone number. Do not ask for them here.`,
      };
    },
  },
  {
    name: 'order_status',
    title: 'Read an order',
    description: 'Read an order this customer placed in this chat, by its reference. The status awaiting_contact means the customer still has to enter a name and phone number at order_url, and confirmed means the shop has them.',
    inputSchema: {
      type: 'object',
      properties: {
        ref: { type: 'string', maxLength: 20, description: 'The reference place_order returned, such as QT-7K4M9P.' },
      },
      required: ['ref'],
      additionalProperties: false,
    },
    annotations: READS,
    run: ({ ref }, context) => context.orders.read(ref, visitorOf(context)),
  },
];

const textResult = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });

function callTool({ name, arguments: args = {} }, context) {
  const tool = TOOLS.find((item) => item.name === name);
  try {
    if (!tool) {
      throw new ShopError('unknown_tool', `There is no tool "${name}". The tools are: ${TOOLS.map((item) => item.name).join(', ')}.`);
    }
    validate(tool.inputSchema, args);
    return textResult(JSON.stringify(tool.run(args, context)));
  } catch (error) {
    if (error instanceof ShopError) {
      return textResult(error.message, true);
    }
    throw error;
  }
}

// An MCP server for one request. `context` holds the order book, the visitor's id or null, and
// countWrite, which throws when the caller places orders too fast.
export function createShopServer(context) {
  const server = new Server({ name: 'qatra', version: '0.1.0' }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS.map(({ run, ...tool }) => tool) }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => callTool(params, context));
  return server;
}
