// Starts the server on a free port, with small pages of its own, and calls it as a browser, a script and an MCP client.

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createApp } from '../src/app.mjs';

const VISITOR = '3f0c8a52-6f0e-4a57-9d0b-2f1f7c1f6a11';
const OTHER = '9b1d6c1e-8a43-4a0e-b6a5-0d7c5b1f2e22';
const KEY = 'tpk_test-1';
const JSON_TYPE = { 'content-type': 'application/json' };

let folder;
let app;
let base;

async function start(options = {}) {
  const server = createApp({ publicDir: join(folder, 'public'), viewsDir: join(folder, 'views'), ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'qatra-'));
  await mkdir(join(folder, 'public', 'css'), { recursive: true });
  await mkdir(join(folder, 'views'));
  await writeFile(join(folder, 'secret.txt'), 'secret');
  await writeFile(join(folder, 'public', '.env'), 'secret');
  await writeFile(join(folder, 'public', 'css', 'site.css'), 'body { margin: 0 }'.repeat(50));
  for (const name of ['ar', 'fr', 'en', 'order', 'signed-in']) {
    await writeFile(join(folder, 'views', `${name}.html`), `<p id="${name}" data-site-key="{{SITE_KEY}}"></p>`);
  }
  ({ server: app, base } = await start({ siteKey: KEY }));
});

after(async () => {
  app.close();
  app.closeAllConnections();
  await rm(folder, { recursive: true });
});

// A GET that sends the path as written: fetch would resolve the .. of the address before it leaves.
async function rawStatus(path) {
  const { hostname, port } = new URL(base);
  const sent = request({ hostname, port, path }).end();
  const [response] = await once(sent, 'response');
  response.resume();
  return response.statusCode;
}

const post = (path, body, headers = JSON_TYPE) => fetch(`${base}${path}`, {
  method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body),
});

async function connect(query = `?visitor=${VISITOR}`, address = base) {
  const client = new Client({ name: 'qatra-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${address}/api/mcp${query}`)));
  return {
    client,
    async call(name, args = {}) {
      const { isError, content } = await client.callTool({ name, arguments: args });
      return isError ? { error: content[0].text } : JSON.parse(content[0].text);
    },
  };
}

test('the pages carry the site key and a Content-Security-Policy', async () => {
  for (const [path, id] of [['/', 'ar'], ['/fr', 'fr'], ['/en', 'en'], ['/order/QT-ABCDEF', 'order'], ['/signed-in', 'signed-in']]) {
    const response = await fetch(base + path);
    assert.equal(await response.text(), `<p id="${id}" data-site-key="${KEY}"></p>`);
    assert.match(response.headers.get('content-security-policy'), /script-src 'self';.*connect-src 'self' https:\/\/openrouter\.ai/);
    // Without no-transform, Cloudflare adds a script that the policy blocks.
    assert.equal(response.headers.get('cache-control'), 'no-cache, no-transform');
  }
  assert.equal(await (await fetch(`${base}/.well-known/tensorpass-site.txt`)).text(), `tensorpass-key=${KEY}\n`);
});

test('without a site key the token is emptied and the key file is absent', async () => {
  const { server, base: address } = await start();
  assert.match(await (await fetch(address)).text(), /data-site-key=""/);
  assert.equal((await fetch(`${address}/.well-known/tensorpass-site.txt`)).status, 404);
  server.close();
  assert.throws(() => createApp({ siteKey: 'tpk_"><script>' }), /must look like/);
});

test('files come with their type, compressed, and are not sent twice', async () => {
  const css = await fetch(`${base}/assets/css/site.css`, { headers: { 'accept-encoding': 'gzip, br' } });
  assert.equal(css.status, 200);
  assert.equal(css.headers.get('content-type'), 'text/css; charset=utf-8');
  assert.equal(css.headers.get('content-encoding'), 'br');
  assert.match(await css.text(), /^body/);
  const again = await fetch(`${base}/assets/css/site.css`, {
    headers: { 'accept-encoding': 'gzip, br', 'if-none-match': css.headers.get('etag') },
  });
  assert.equal(again.status, 304);

  const types = {
    '/vendor/aiconnect.js': 'text/javascript; charset=utf-8',
    '/vendor/aiconnect-callback.js': 'text/javascript; charset=utf-8',
    '/vendor/fonts/reem-kufi/400.css': 'text/css; charset=utf-8',
    '/vendor/fonts/geist/files/geist-latin-wght-normal.woff2': 'font/woff2',
    '/vendor/fonts/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2': 'font/woff2',
  };
  for (const [path, type] of Object.entries(types)) {
    const response = await fetch(base + path);
    await response.arrayBuffer();
    assert.deepEqual([response.status, response.headers.get('content-type')], [200, type], path);
  }
});

test('no address reaches a file outside the public folders', async () => {
  const paths = [
    '/assets/../secret.txt', '/assets/..%2fsecret.txt', '/assets/%2e%2e/secret.txt', '/assets/..%5csecret.txt',
    '/assets/css/..%2f..%2f..%2fsecret.txt', '/assets/%252e%252e/secret.txt', '/assets/.env', '/assets//secret.txt',
    '/assets/C:%5cWindows%5cwin.ini', '/assets/css%00.css', '/assets/%E0%A4%A', '/assets/css',
    '/vendor/package.json', '/vendor/aiconnect.js.map', '/vendor/server.js', '/vendor/fonts/reem-kufi/package.json',
    '/vendor/fonts/reem-kufi/..%2fibm-plex-sans-arabic%2f400.css', '/vendor/fonts/other/400.css',
  ];
  for (const path of paths) {
    assert.equal(await rawStatus(path), 404, path);
  }
});

test('the JSON API lists the shop and quotes a basket', async () => {
  const { products } = await (await fetch(`${base}/api/products`)).json();
  assert.equal(products.length, 8);
  const { wilayas } = await (await fetch(`${base}/api/wilayas`)).json();
  assert.equal(wilayas.length, 58);
  assert.deepEqual(Object.keys(wilayas[0]).sort(), ['ar', 'code', 'days', 'desk_dzd', 'en', 'fr', 'home_dzd']);

  const quoted = await post('/api/quote', { items: [{ product_id: 'hilal', quantity: 1 }], wilaya: 16, method: 'desk' });
  assert.equal((await quoted.json()).total_dzd, 8600 + 250);
  const refused = await post('/api/quote', { items: [{ product_id: 'hilal', quantity: 0 }], wilaya: 16, method: 'desk' });
  assert.equal(refused.status, 400);
  assert.match((await refused.json()).error, /quantity/);
});

test('a body that is too large, not JSON or from another site is refused', async () => {
  assert.equal((await post('/api/quote', `"${'x'.repeat(20_000)}"`)).status, 413);
  assert.equal((await post('/api/mcp', `"${'x'.repeat(70_000)}"`, { ...JSON_TYPE, accept: 'application/json, text/event-stream' })).status, 413);
  assert.equal((await post('/api/quote', '{}', { 'content-type': 'text/plain' })).status, 415);
  const malformed = await post('/api/orders/QT-ABCDEF/contact', '{"phone":"0551234567"');
  assert.equal(malformed.status, 400);
  assert.doesNotMatch(await malformed.text(), /0551234567/);
  const foreign = { ...JSON_TYPE, origin: 'https://other.example' };
  assert.equal((await post('/api/quote', '{}', foreign)).status, 403);
  assert.equal((await post('/api/mcp', '{}', foreign)).status, 403);
  assert.equal((await fetch(`${base}/api/mcp`)).status, 405);
  assert.equal((await fetch(`${base}/nothing`)).status, 404);
});

test('an MCP client searches, quotes, orders and reads the order back', async () => {
  const { client, call } = await connect();
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => [tool.name, tool.annotations.readOnlyHint]), [
    ['search_products', true], ['get_product', true], ['delivery_price', true],
    ['quote_order', true], ['place_order', false], ['order_status', true],
  ]);
  assert.equal(tools.every((tool) => tool.inputSchema.additionalProperties === false), true);

  const { products } = await call('search_products', { query: 'فانوس للشرفة' });
  assert.deepEqual(products.map((product) => product.id), ['bahr']);
  assert.match((await call('search_products', { query: 'xyz' })).message, /pendant, lantern, table/);
  assert.match((await call('search_products', { colour: 'red' })).error, /colour is not an argument/);
  assert.match((await call('delivery_price', { wilaya: 'Bordj' })).error, /34 .*50 /);
  assert.deepEqual((await call('delivery_price', { wilaya: 'Alger' })).prices, [
    { method: 'home', delivery_dzd: 400 }, { method: 'desk', delivery_dzd: 250 },
  ]);

  const basket = { items: [{ product_id: 'bahr', quantity: 1 }], wilaya: 'Sétif', method: 'home' };
  assert.match((await call('quote_order', basket)).error, /language is required/);
  const { total_dzd: total, confirm } = await call('quote_order', { ...basket, language: 'ar' });
  assert.equal(total, 17900 + 700);
  assert.deepEqual(confirm, { lamps: '1 × فانوس البحر', delivery: 'سطيف، إلى باب المنزل', total: '18600 دج' });
  assert.match((await call('place_order', { ...confirm, total: '17900 دج' })).error, /Nothing was ordered/);
  assert.match((await call('place_order', { ...confirm, items: basket.items })).error, /items is not an argument/);
  const order = await call('place_order', confirm);
  assert.deepEqual([order.items.length, order.items[0].product_id, order.total_dzd], [1, 'bahr', total]);
  assert.equal(order.order_url, `/order/${order.ref}`);
  assert.equal((await call('place_order', confirm)).ref, order.ref);
  assert.equal((await call('order_status', { ref: order.ref })).status, 'awaiting_contact');

  const address = `/api/orders/${order.ref}`;
  assert.equal((await fetch(`${base}${address}?visitor=${OTHER}`)).status, 404);
  assert.equal((await fetch(base + address)).status, 404);
  const contact = { visitor: VISITOR, name: 'Client Test', phone: '٠٥٥١ ٢٣ ٤٥ ٦٧' };
  assert.equal((await post(`${address}/contact`, { ...contact, visitor: OTHER })).status, 404);
  assert.equal((await post(`${address}/contact`, contact)).status, 200);
  assert.equal((await (await fetch(`${base}${address}?visitor=${VISITOR}`)).json()).status, 'confirmed');

  const status = await call('order_status', { ref: order.ref });
  assert.equal(status.status, 'confirmed');
  assert.doesNotMatch(JSON.stringify(status), /551234567|Client Test/);
  await client.close();
});

test('another visitor cannot read the order, and without a visitor id only the catalogue works', async () => {
  const mine = await connect();
  const basket = { items: [{ product_id: 'nour', quantity: 1 }], wilaya: '16', method: 'home', language: 'fr' };
  const { confirm } = await mine.call('quote_order', basket);
  const { ref } = await mine.call('place_order', confirm);
  const other = await connect(`?visitor=${OTHER}`);
  assert.match((await other.call('place_order', confirm)).error, /not a quote this customer received/);
  assert.match((await other.call('order_status', { ref })).error, /There is no order/);
  for (const query of ['', '?visitor=1']) {
    const { call, client } = await connect(query);
    assert.equal((await call('search_products')).products.length, 8);
    const quoted = await call('quote_order', basket);
    assert.deepEqual([quoted.total_dzd, quoted.confirm], [12400, undefined]);
    assert.match((await call('place_order', confirm)).error, /no visitor id/);
    assert.match((await call('order_status', { ref })).error, /no visitor id/);
    await client.close();
  }
  await mine.client.close();
  await other.client.close();
});

test('too many requests from one address are refused', async () => {
  const { server, base: address } = await start();
  const send = () => fetch(`${address}/api/orders/QT-ABCDEF/contact`, { method: 'POST', headers: JSON_TYPE, body: '{}' });
  for (let count = 0; count < 20; count += 1) {
    assert.equal((await send()).status, 404);
  }
  const refused = await send();
  assert.equal(refused.status, 429);
  assert.ok(Number(refused.headers.get('retry-after')) > 0);
  server.close();
});

test('behind Cloudflare each visitor has a limit of their own', async () => {
  const { server, base: address } = await start({ trustProxy: 'cloudflare' });
  // The nearest proxy, the last entry of X-Forwarded-For, is the same for everyone.
  const send = async (visitor) => (await fetch(`${address}/api/orders/QT-ABCDEF/contact`, {
    method: 'POST', headers: { ...JSON_TYPE, 'cf-connecting-ip': visitor, 'x-forwarded-for': `${visitor}, 10.0.0.1` }, body: '{}',
  })).status;
  for (let count = 0; count < 20; count += 1) {
    assert.equal(await send('192.0.2.1'), 404);
  }
  assert.equal(await send('192.0.2.1'), 429);
  assert.equal(await send('192.0.2.2'), 404);
  server.close();
});
