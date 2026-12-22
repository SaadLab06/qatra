// The shop's HTTP server: its pages, their files, a small JSON API and the MCP endpoint. handleMcp follows
// examples/web-components/server.mjs of AI Connect (https://github.com/tensorpass/aiconnect), Copyright TensorPass,
// Apache-2.0.

import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { addressOf } from './address.mjs';
import { ShopError } from './errors.mjs';
import { createFileSender, fileInside } from './files.mjs';
import { createLimiter } from './limits.mjs';
import { createOrderBook, quote, readVisitor } from './orders.mjs';
import { originAllowed } from './origin.mjs';
import { PRODUCTS } from './products.mjs';
import { setSecurityHeaders } from './security.mjs';
import { createShopServer } from './tools.mjs';
import { WILAYAS } from './wilayas.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// AI Connect for the browser, as `npm run build` bundles it from sdk/.
const BUILD_DIR = join(ROOT, 'build');
const BUILD_FILES = new Set(['aiconnect.js', 'aiconnect-callback.js']);
const FONTS = { 'reem-kufi': '@fontsource', 'ibm-plex-sans-arabic': '@fontsource', geist: '@fontsource-variable' };
const FONT_DIRS = new Map(Object.entries(FONTS).map(([name, scope]) => [
  name, dirname(fileURLToPath(import.meta.resolve(`${scope}/${name}/package.json`))),
]));

const SITE_KEY = /^tpk_[\w-]+$/;
const MAX_JSON_BYTES = 16 * 1024;
const MAX_MCP_BYTES = 64 * 1024;
// One question to the chat takes about ten MCP requests.
const MCP_PER_MINUTE = 120;
const WRITES_PER_MINUTE = 20;
const MONTH = 'public, max-age=2592000';
// A proxy such as Cloudflare adds a script of its own to a page, which the Content-Security-Policy then blocks.
const AS_SENT = 'no-cache, no-transform';

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);

function sendText(response, status, text) {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end(text);
}

function sendJson(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    .end(JSON.stringify(value));
}

// The JSON object of a request's body. What the body holds is never logged or repeated in an error, since it may be
// a name and a phone number.
async function readJson(request) {
  if (!/^application\/json\b/i.test(request.headers['content-type'] ?? '')) {
    throw new ShopError('not_json', 'Send the body as application/json.', 415);
  }
  const chunks = [];
  let size = 0;
  // Leaving the loop must not destroy the socket, which still has the 413 to send.
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_JSON_BYTES) {
      throw new ShopError('too_large', `The body is over ${MAX_JSON_BYTES} bytes.`, 413);
    }
    chunks.push(chunk);
  }
  let value;
  try {
    value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    value = null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ShopError('not_json', 'The body must be a JSON object.');
  }
  return value;
}

// `trustProxy` is explained in address.mjs.
export function createApp({
  siteKey = '', publicDir = join(ROOT, 'public'), viewsDir = join(ROOT, 'views'), trustProxy = '', now = Date.now,
} = {}) {
  if (siteKey && !SITE_KEY.test(siteKey)) {
    throw new Error('TENSORPASS_SITE_KEY must look like tpk_ followed by letters, digits, - or _.');
  }
  const orders = createOrderBook({ now });
  const sendFile = createFileSender();
  const mcpLimiter = createLimiter({ limit: MCP_PER_MINUTE, now });
  const writeLimiter = createLimiter({ limit: WRITES_PER_MINUTE, now });

  function count(limiter, request) {
    const seconds = limiter(addressOf(request, trustProxy));
    if (seconds) {
      throw new ShopError('too_many_requests', `Too many requests. Try again in ${seconds} seconds.`, 429, seconds);
    }
  }

  const page = (name) => ({ request, response }) => sendFile(request, response, join(viewsDir, name), {
    cacheControl: AS_SENT,
    render: (html) => html.replaceAll('{{SITE_KEY}}', escapeHtml(siteKey)),
  });

  function vendorFile({ request, response, params: [name] }) {
    return BUILD_FILES.has(name) && sendFile(request, response, join(BUILD_DIR, name));
  }

  function fontFile({ request, response, params: [name, path] }) {
    const root = FONT_DIRS.get(name);
    return Boolean(root) && /\.(?:css|woff2)$/.test(path)
      && sendFile(request, response, fileInside(root, path), { cacheControl: MONTH });
  }

  // Serves MCP statelessly over Streamable HTTP, one server and transport per request. The transport reads the body
  // itself, so malformed JSON gets a JSON-RPC parse error.
  async function handleMcp({ request, response, url }) {
    count(mcpLimiter, request);
    const server = createShopServer({
      orders,
      visitor: readVisitor(url.searchParams.get('visitor')),
      countWrite: () => count(writeLimiter, request),
    });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: MAX_MCP_BYTES,
    });
    response.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(request, response);
  }

  // Each route answers, or returns false for a 404.
  const ROUTES = [
    ['GET', /^\/$/, page('ar.html')],
    ['GET', /^\/fr$/, page('fr.html')],
    ['GET', /^\/en$/, page('en.html')],
    ['GET', /^\/order\/[^/]+$/, page('order.html')],
    ['GET', /^\/signed-in$/, page('signed-in.html')],
    ['GET', /^\/assets\/(.+)$/, ({ request, response, params: [path] }) => sendFile(request, response, fileInside(publicDir, path))],
    ['GET', /^\/vendor\/([\w-]+\.js)$/, vendorFile],
    ['GET', /^\/vendor\/fonts\/([\w-]+)\/(.+)$/, fontFile],
    ['GET', /^\/\.well-known\/tensorpass-site\.txt$/, ({ response }) => (
      siteKey ? sendText(response, 200, `tensorpass-key=${siteKey}\n`) : false
    )],
    ['GET', /^\/healthz$/, ({ response }) => sendText(response, 200, 'ok')],
    ['GET', /^\/api\/products$/, ({ response }) => sendJson(response, 200, { products: PRODUCTS })],
    ['GET', /^\/api\/wilayas$/, ({ response }) => sendJson(response, 200, { wilayas: WILAYAS })],
    ['POST', /^\/api\/quote$/, async ({ request, response }) => sendJson(response, 200, quote(await readJson(request)))],
    ['GET', /^\/api\/orders\/([^/]+)$/, ({ response, url, params: [ref] }) => (
      sendJson(response, 200, orders.read(ref, readVisitor(url.searchParams.get('visitor'))))
    )],
    ['POST', /^\/api\/orders\/([^/]+)\/contact$/, async ({ request, response, params: [ref] }) => {
      count(writeLimiter, request);
      const { visitor, name, phone } = await readJson(request);
      sendJson(response, 200, orders.confirm(ref, readVisitor(visitor), { name, phone }));
    }],
    ['POST', /^\/api\/mcp$/, handleMcp],
  ];

  async function route(request, response) {
    if (!URL.canParse(request.url, 'http://localhost')) {
      throw new ShopError('bad_address', 'The address is not valid.');
    }
    const url = new URL(request.url, 'http://localhost');
    const matches = ROUTES.filter(([, pattern]) => pattern.test(url.pathname));
    const method = request.method === 'HEAD' ? 'GET' : request.method;
    const match = matches.find(([allowed]) => allowed === method);
    if (matches.length && !match) {
      response.setHeader('Allow', matches[0][0]);
      throw new ShopError('method_not_allowed', `This address takes ${matches[0][0]}.`, 405);
    }
    if (method === 'POST' && !originAllowed(request)) {
      throw new ShopError('origin_not_allowed', 'This address answers the pages of this site only.', 403);
    }
    const [, pattern, handler] = match ?? [];
    const params = pattern ? url.pathname.match(pattern).slice(1) : [];
    if (!handler || await handler({ request, response, url, params }) === false) {
      throw new ShopError('not_found', 'There is nothing at this address.', 404);
    }
  }

  return createServer((request, response) => {
    setSecurityHeaders(response);
    route(request, response).catch((error) => {
      const known = error instanceof ShopError;
      if (!known) {
        console.error(error);
      }
      if (response.headersSent) {
        response.destroy();
        return;
      }
      if (error.retryAfter) {
        response.setHeader('Retry-After', error.retryAfter);
      }
      if (!request.complete) {
        // The rest of a refused body is not worth reading.
        response.setHeader('Connection', 'close');
      }
      sendJson(response, known ? error.status : 500, known
        ? { error: error.message, code: error.code }
        : { error: 'The shop failed to answer.', code: 'server_error' });
    });
  });
}
