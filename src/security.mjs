// The headers of every answer.

// The TensorPass app on an Android phone answers a page over a WebSocket on the phone's loopback, on one of these
// ports. `npx @tensorpass/aiconnect local-sources` prints the list, which names each port because a wildcard would
// open every other service on the phone to the page.
const APP_SOURCES = Array.from({ length: 10 }, (_, index) => `ws://127.0.0.1:${47760 + index}`);

const POLICY = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  // public/vendor/light-drop.js adds a <style> element with no nonce. The rest of the pages needs no inline style.
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:'],
  // The two hosts are the web accounts a visitor without AI Wallet can sign in to.
  'connect-src': ["'self'", 'https://openrouter.ai', 'https://plan.tensorpass.app', ...APP_SOURCES],
  'object-src': ["'none'"],
  'base-uri': ["'none'"],
  'form-action': ["'self'"],
  'frame-ancestors': ["'none'"],
};

const HEADERS = {
  'Content-Security-Policy': Object.entries(POLICY).map(([name, sources]) => `${name} ${sources.join(' ')}`).join('; '),
  'X-Content-Type-Options': 'nosniff',
  // A stricter value would send `Origin: null` to TensorPass, which reads the origin to accept the site key.
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=()',
};

export function setSecurityHeaders(response) {
  for (const [name, value] of Object.entries(HEADERS)) {
    response.setHeader(name, value);
  }
}
