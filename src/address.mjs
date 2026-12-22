// The address a request is counted under.

import { isIP } from 'node:net';

// The /64 of an IPv6 address, since one visitor usually has a whole /64 to pick addresses from. Any other address, an
// IPv4 one written as IPv6 included, stays itself.
function networkOf(address) {
  if (isIP(address) !== 6) {
    return address;
  }
  // URL writes every form of an address the same way.
  const [head, tail] = new URL(`http://[${address.replace(/%.*/, '')}]`).hostname.slice(1, -1).split('::')
    .map((part) => (part ? part.split(':') : []));
  const groups = tail ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail] : head;
  const mapped = groups.slice(0, 6).join(':') === '0:0:0:0:0:ffff';
  return mapped ? groups.join(':') : `${groups.slice(0, 4).join(':')}::/64`;
}

// `trustProxy` says which header holds the visitor's address. '1' reads the last entry of X-Forwarded-For, the one the
// nearest proxy added. 'cloudflare' reads CF-Connecting-IP, for a server with more proxies between Cloudflare and
// itself, where that last entry is the same for everyone. Both headers are only worth something when no caller can go
// around the proxy. Without a valid address in the header, the connection's own counts.
export function addressOf({ headers, socket }, trustProxy) {
  const given = trustProxy === 'cloudflare' ? headers['cf-connecting-ip']
    : trustProxy === '1' ? headers['x-forwarded-for']?.split(',').at(-1).trim() : undefined;
  return networkOf(isIP(given ?? '') ? given : socket.remoteAddress);
}
