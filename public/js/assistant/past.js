// The past chats, in the thread's place: one row a chat, with its first question and its time. A row opens its chat, and
// the bin asks once before it deletes. Under the list stand the account that answers and the way to disconnect it.

import { titleOf, whenOf } from './chats.js';
import { accountOf } from './connection.js';
import { el, iconButton } from './dom.js';

export function createPast({ lang, words, client, conversation, onOpen, onDisconnect }) {
  const list = el('ul', { class: 'as-rows', 'aria-label': words.past, tabindex: '-1' });
  const account = el('div', { class: 'as-account' });
  const node = el('div', { class: 'as-past' }, list, account);
  let drawn = null;

  const openers = () => [...list.querySelectorAll('.as-chat')];

  // Deleting is asked once, in the row itself.
  function ask(item, asked) {
    item.classList.toggle('as-asked', asked);
    item.querySelector('.as-bin').hidden = asked;
    item.querySelector('.as-sure').hidden = !asked;
  }

  function forget(id) {
    const at = conversation.chats.findIndex((chat) => chat.id === id);
    conversation.forget(id);
    draw();
    (openers()[Math.min(at, openers().length - 1)] ?? list).focus({ preventScroll: true });
  }

  function chatRow(chat, current) {
    const title = titleOf(chat);
    const sure = el('button', { class: 'as-sure', type: 'button', 'aria-label': words.forget(title), hidden: true, onclick: () => forget(chat.id) }, words.remove);
    const bin = iconButton('remove', words.forget(title), () => {
      ask(item, true);
      sure.focus({ preventScroll: true });
    });
    bin.classList.add('as-bin');
    const item = el('li', { class: 'as-chat-row' },
      el('button', {
        class: 'as-row g2-box as-chat', type: 'button', 'aria-current': chat.id === current ? 'true' : null, onclick: () => onOpen(chat.id),
      }, el('span', { dir: 'auto' }, title), el('time', { datetime: new Date(chat.at).toISOString() }, whenOf(chat.at, lang))),
      bin, sure);
    sure.addEventListener('blur', () => ask(item, false));
    sure.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault(); // one step back at a time
        ask(item, false);
        bin.focus({ preventScroll: true });
      }
    });
    return item;
  }

  function drawAccount() {
    const { state } = client;
    const line = accountOf(client, words);
    const key = state.status === 'noWallet' ? state.activeKey : null;
    account.replaceChildren(...[
      line && el('div', { class: 'as-answers' }, el('p', {}, line),
        state.status === 'connected' ? el('button', { class: 'as-text', type: 'button', onclick: onDisconnect }, words.disconnect) : null),
      key && el('p', {}, `${words.key} `, el('a', { href: key.url, target: '_blank', rel: 'noopener' }, words.deleteKey)),
      el('p', {}, words.personal),
    ].filter(Boolean));
  }

  function draw() {
    const { chats, id } = conversation;
    const sign = JSON.stringify([chats.map((chat) => [chat.id, chat.at]), id, accountOf(client, words), client.state.activeKey?.url]);
    if (sign === drawn) {
      return;
    }
    drawn = sign;
    list.replaceChildren(...chats.length
      ? chats.map((chat) => chatRow(chat, id))
      : [el('li', { class: 'as-none' }, el('p', { class: 'as-lead' }, words.none), el('p', { class: 'as-note' }, words.kept))]);
    drawAccount();
  }

  return {
    node,
    draw,
    start() {
      draw();
      (openers()[0] ?? list).focus({ preventScroll: true });
    },
  };
}
