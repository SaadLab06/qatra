// Which account answers, and the ways to connect one, read from the SDK's connection state.

import { WEB_ACCOUNT_NAMES } from '/vendor/aiconnect.js';
import { failureOf } from './words.js';

// The way to AI Wallet: connect the one this browser has, or the step that gets it on this device.
function walletWay(client, words) {
  if (client.walletHost) {
    return { label: words.ways.connect, act: () => client.connect() };
  }
  const route = client.walletRoute;
  switch (route.kind) {
    case 'androidApp':
      return { label: words.ways.app, act: () => client.handOverToApp() };
    case 'iphoneBrowser':
      return route.safariUrl
        ? { label: words.ways.safari, href: route.safariUrl }
        : { label: words.ways.app, href: route.appUrl };
    case 'iphoneSafari':
      return { label: words.ways.install, href: route.appUrl, away: true };
    default:
      return { label: words.ways.install, href: route.url, away: true };
  }
}

// With a wallet connected too, the SDK keeps asking the wallet until the visitor picks. Signing in is that pick.
function signIn(client, id) {
  const stop = client.subscribe((state) => {
    if (state.otherSource === id) {
      stop();
      client.answerWith('web');
    }
  });
  return client.signIn(id);
}

// Each way is `{ label, act }` or `{ label, href }`. `act` runs in the visitor's click, which lets a window open.
// A wallet that answers already is not offered again.
export const waysOf = (client, words) => [
  ...client.state.status === 'connected' && !client.state.account ? [] : [walletWay(client, words)],
  ...client.webAccounts.map((id) => ({ label: words.ways[id], act: () => signIn(client, id) })),
];

// What the connection is doing: `{ line, busy, cancel }`. `line` is null when there is nothing to add.
export function stepOf(client, words) {
  const { state } = client;
  switch (state.status) {
    case 'checking':
      return { line: words.checking, busy: true };
    case 'connecting':
      return { line: words.connecting, busy: true };
    case 'signingIn':
      return { line: words.signingIn(WEB_ACCOUNT_NAMES[state.account]), busy: true, cancel: () => client.cancelSignIn() };
    case 'error':
      return { line: words.failures[failureOf(state.code)] };
    case 'noWallet':
      if (state.signInFailure) {
        return { line: words.signInFailed(WEB_ACCOUNT_NAMES[state.signInFailure.account]) };
      }
      return { line: state.free?.ended ? words.failures.freeOver : null };
    default:
      return { line: null };
  }
}

// The account that answers, as the header names it, or null.
export function accountOf({ state }, words) {
  if (state.status === 'connected') {
    return words.account(state.providerName);
  }
  return state.status === 'noWallet' && state.free?.session ? words.free(state.free.left) : null;
}
