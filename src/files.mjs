// Serves files from disk with their type, an ETag and a compressed body. Bodies are kept in memory and read again
// when the file changes.

import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
};
const NOT_FOUND = new Set(['ENOENT', 'ENOTDIR', 'EISDIR', 'ENAMETOOLONG']);
const BROTLI_QUALITY = 6;

const compress = {
  br: (body) => promisify(brotliCompress)(body, { params: { [constants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY } }),
  gzip: promisify(gzip),
};

// The path of a file inside `root` for the end of an address, or null. A segment may not start with a dot, which
// refuses .. and hidden files, nor hold a character that Windows reads as a separator, a drive or a stream.
export function fileInside(root, address) {
  let path;
  try {
    path = decodeURIComponent(address);
  } catch {
    return null;
  }
  const segments = path.split('/');
  if (/[\\:\0]/.test(path) || segments.some((segment) => segment === '' || segment.startsWith('.'))) {
    return null;
  }
  const file = join(root, ...segments);
  return file.startsWith(root + sep) ? file : null;
}

function encodingFor(request, type) {
  if (!/^text\/|json|svg/.test(type)) {
    return null;
  }
  const accepted = request.headers['accept-encoding'] ?? '';
  return ['br', 'gzip'].find((name) => new RegExp(`\\b${name}\\b`).test(accepted)) ?? null;
}

export function createFileSender() {
  const cache = new Map();

  async function load(file, render) {
    const { mtimeMs, size } = await stat(file);
    const cached = cache.get(file);
    if (cached && cached.mtimeMs === mtimeMs && cached.size === size) {
      return cached;
    }
    const raw = await readFile(file);
    const body = render ? Buffer.from(render(raw.toString('utf8'))) : raw;
    const entry = { mtimeMs, size, body, hash: createHash('sha256').update(body).digest('base64url').slice(0, 16), encoded: {} };
    cache.set(file, entry);
    return entry;
  }

  // Sends a file, or returns false when there is none. `render` changes its text first, the same way every time.
  return async function sendFile(request, response, file, { cacheControl = 'no-cache', render } = {}) {
    const type = file && TYPES[extname(file).toLowerCase()];
    if (!type) {
      return false;
    }
    let entry;
    try {
      entry = await load(file, render);
    } catch (error) {
      if (NOT_FOUND.has(error.code)) {
        return false;
      }
      throw error;
    }
    const encoding = encodingFor(request, type);
    const etag = `"${entry.hash}${encoding ? `-${encoding}` : ''}"`;
    const headers = { ETag: etag, 'Cache-Control': cacheControl, Vary: 'Accept-Encoding' };
    if (request.headers['if-none-match']?.includes(etag)) {
      response.writeHead(304, headers).end();
      return true;
    }
    const body = encoding ? await (entry.encoded[encoding] ??= compress[encoding](entry.body)) : entry.body;
    response.writeHead(200, {
      ...headers,
      'Content-Type': type,
      'Content-Length': body.length,
      ...(encoding ? { 'Content-Encoding': encoding } : {}),
    });
    response.end(request.method === 'HEAD' ? undefined : body);
    return true;
  };
}
