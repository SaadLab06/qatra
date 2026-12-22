// The address the rate limit counts, by the proxy the server is told to trust.

import assert from 'node:assert/strict';
import test from 'node:test';
import { addressOf } from '../src/address.mjs';

const SOCKET = '192.0.2.200';
const address = (trustProxy, headers, remoteAddress = SOCKET) => addressOf({ headers, socket: { remoteAddress } }, trustProxy);
const both = { 'cf-connecting-ip': '192.0.2.1', 'x-forwarded-for': '192.0.2.8, 192.0.2.9' };

test('each header counts only when its proxy is trusted', () => {
  assert.equal(address('', both), SOCKET);
  assert.equal(address('1', both), '192.0.2.9');
  assert.equal(address('cloudflare', both), '192.0.2.1');
});

test('without one valid address in the header, the connection counts', () => {
  for (const value of [undefined, '', 'unknown', '192.0.2.1, 192.0.2.2', '192.0.2.1:80', '192.0.2.999', '[2001:db8::1]']) {
    assert.equal(address('cloudflare', { ...both, 'cf-connecting-ip': value }), SOCKET, value);
  }
  assert.equal(address('1', { 'cf-connecting-ip': '192.0.2.1' }), SOCKET);
  assert.equal(address('1', { 'x-forwarded-for': '192.0.2.8, unknown' }), SOCKET);
});

test('IPv6 visitors count by /64, and IPv4 ones written as IPv6 by address', () => {
  const visitor = (value) => address('cloudflare', { 'cf-connecting-ip': value });
  assert.equal(visitor('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2::/64');
  assert.equal(visitor('2001:0DB8:1:2::9'), '2001:db8:1:2::/64');
  assert.equal(visitor('2001:db8::1'), '2001:db8:0:0::/64');
  assert.notEqual(visitor('2001:db8:1:3::9'), visitor('2001:db8:1:2::9'));
  assert.notEqual(visitor('::ffff:192.0.2.1'), visitor('::ffff:192.0.2.2'));
  assert.equal(address('', {}, 'fe80::1%eth0'), 'fe80:0:0:0::/64');
});
