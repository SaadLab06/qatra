// Draws the conversation in the panel's log. Each change gives the whole list of what should be there, and only what
// changed is drawn again, so the rest keeps its place, its focus and its movement.

import { withPageAmounts } from './amounts.js';
import { blocksOf } from './answer.js';
import { stepOf, waysOf } from './connection.js';
import { el } from './dom.js';
import { PLACE_ORDER } from './policy.js';
import { drawAllow, drawOrder } from './receipt.js';
import { orderUnknown, turnsOf } from './transcript.js';
import { failureOf, helpsToSwitch } from './words.js';

const MOST_STAGGERED = 8;
const NEAR_END = 60;

const runs = (items) => items.map(({ text, bold }) => (bold ? el('strong', {}, text) : text));

function drawBlock({ kind, items }) {
  if (kind === 'line') {
    return el('p', { class: 'as-line', dir: 'auto' }, ...runs(items[0]));
  }
  const list = items.map((item) => el('li', { dir: 'auto' }, ...runs(item)));
  return kind === 'steps' ? el('ol', { class: 'as-steps' }, ...list) : el('ul', { class: 'as-points' }, ...list);
}

const chip = ({ label, act, href, away }, main = false) => (href
  ? el('a', { class: main ? 'as-main' : 'as-chip', href, target: away ? '_blank' : null, rel: away ? 'noopener' : null }, label)
  : el('button', { class: main ? 'as-main' : 'as-chip', type: 'button', onclick: act }, label));
const chips = (...items) => el('div', { class: 'as-chips' }, ...items);

export function createThread({ log, lang, words, client, conversation, spots, onShow, onSuggest, onFocusLost }) {
  const targets = [...spots.keys()];
  const signs = new WeakMap(); // what each drawn element was drawn from

  function patch(items) {
    const before = new Map([...log.children].map((node) => [node.dataset.key, node]));
    let fresh = 0;
    let focusLost = false;
    items.forEach(({ key, sign = '', draw }, index) => {
      const old = before.get(key);
      let node = old;
      if (!old || signs.get(old) !== sign) {
        const held = Boolean(old?.contains(document.activeElement));
        node = draw();
        node.dataset.key = key;
        signs.set(node, sign);
        if (old) {
          old.replaceWith(node);
          const next = held ? node.querySelector('button, a') : null;
          next?.focus({ preventScroll: true });
          focusLost ||= held && !next;
        } else {
          node.classList.add('as-rise');
          node.style.setProperty('--i', Math.min(fresh, MOST_STAGGERED));
          fresh += 1;
        }
      }
      before.delete(key);
      if (log.children[index] !== node) {
        log.insertBefore(node, log.children[index] ?? null);
      }
    });
    for (const node of before.values()) {
      focusLost ||= node.contains(document.activeElement);
      node.remove();
    }
    if (focusLost) {
      onFocusLost();
    }
  }

  // The lamps an answer recommends, with the shop's own names and prices and the model's reasons.
  function drawStops(stops, turn, step, ready) {
    const list = el('ol', { class: 'as-steps as-stops' }, ...stops.map(({ target, note }, index) => {
      const spot = spots.get(target);
      const state = step === null ? null : index === step ? 'now' : index < step ? 'done' : null;
      return el('li', { class: state && `as-${state}`, 'aria-current': state === 'now' ? 'step' : null },
        el('p', {}, el('strong', {}, spot.name), spot.price ? el('span', { class: 'as-price' }, spot.price) : null),
        el('p', { class: 'as-reason', dir: 'auto' }, withPageAmounts(note, lang)));
    }));
    return el('div', { class: 'as-group' }, list,
      ready ? chips(chip({ label: words.showMe, act: () => onShow(turn, stops) }, true)) : null);
  }

  const working = (line) => el('p', { class: 'as-working' },
    el('span', { class: 'as-dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')),
    line ? el('span', {}, line) : el('span', { class: 'as-spoken' }, words.thinking));

  // The ways to connect an account, under the question that waits for one.
  function connectItems(ending) {
    const step = stepOf(client, words);
    const failed = ending.code ? words.failures[failureOf(ending.code)] : null;
    if (step.busy) {
      return [
        { key: 'step', sign: step.line, draw: () => working(step.line) },
        ...step.cancel ? [{ key: 'ways', sign: 'cancel', draw: () => chips(chip({ label: words.cancel, act: step.cancel })) }] : [],
      ];
    }
    const line = step.line ?? failed ?? words.waiting;
    const ways = waysOf(client, words);
    return [
      { key: 'step', sign: line, draw: () => el('p', { class: 'as-note' }, line) },
      { key: 'ways', sign: JSON.stringify(ways), draw: () => chips(...ways.map((way) => chip(way))) },
    ];
  }

  function endingItems(ending) {
    const again = { label: words.retry, act: () => conversation.retry() };
    if (ending.kind === 'waiting') {
      return connectItems(ending);
    }
    const line = { stopped: words.stopped, guard: words.guard[ending.code] }[ending.kind]
      ?? words.failures[failureOf(ending.code)];
    const ways = ending.kind === 'failed' && helpsToSwitch(ending.code)
      ? waysOf(client, words).map((way) => ({ ...way, act: way.act && (() => { conversation.waitForAccount(); return way.act(); }) }))
      : [];
    return [
      { key: 'end', sign: line, draw: () => el('p', { class: 'as-note' }, line) },
      ...ending.kind === 'guard' ? [] : [{ key: 'again', sign: ways.length, draw: () => chips(chip(again), ...ways.map((way) => chip(way))) }],
    ];
  }

  function partItems(part, key, { card, again }) {
    if (part.text !== undefined) {
      return blocksOf(part.text, lang).map((block, index) => (
        { key: `${key}-${index}`, sign: JSON.stringify(block), draw: () => drawBlock(block) }
      ));
    }
    const waiting = card?.call.id === part.order.id ? card : undefined;
    if (part.order.outcome === 'pending' && !waiting) {
      return []; // on its way: the working line says so
    }
    // The card shows the call as the SDK read it, which is what runs if it is approved.
    const order = waiting ? { ...part.order, receipt: waiting.call.arguments } : part.order;
    const sign = `${order.outcome} ${Boolean(waiting)}`;
    return [{ key, sign, draw: () => drawOrder(order, words.receipt, lang, { card: waiting, again }) }];
  }

  function suggestions(key, line, questions) {
    return [
      { key: `${key}-line`, sign: line, draw: () => el('p', { class: 'as-intro' }, line) },
      {
        key: `${key}-rows`,
        sign: questions.join('\n'),
        draw: () => el('div', { class: 'as-starters' }, ...questions.map((question) => (
          el('button', { type: 'button', onclick: () => onSuggest(question) }, question)))),
      },
    ];
  }

  // `tour` is `{ turn, step }` while a walkthrough runs, `about` the lamp the visitor just asked about.
  return function draw({ tour, about }) {
    const { messages, declined, ending, busy, doing, card } = conversation.view;
    const turns = turnsOf(messages, { targets, declined });
    const again = orderUnknown(messages);
    const items = turns.flatMap(({ question, parts, stops }, turn) => {
      const running = busy && turn === turns.length - 1;
      const step = tour?.turn === turn ? tour.step : null;
      return [
        { key: `${turn}-question`, sign: question, draw: () => el('p', { class: 'as-question', dir: 'auto' }, question) },
        ...parts.flatMap((part, index) => partItems(part, `${turn}-${index}`, { card: running ? card : null, again })),
        ...stops && !running ? [{
          key: `${turn}-stops`, sign: `${JSON.stringify(stops)} ${step}`, draw: () => drawStops(stops, turn, step, true),
        }] : [],
      ];
    });
    if (card && card.call.name !== PLACE_ORDER) {
      items.push({ key: 'allow', sign: card.call.id, draw: () => drawAllow(card, words.doing[card.call.name] ?? card.call.name, words) });
    }
    if (busy && !card) {
      const line = words.doing[doing];
      items.push({ key: 'working', sign: line ?? '', draw: () => working(line) });
    }
    if (ending) {
      items.push(...endingItems(ending));
    }
    if (about) {
      items.push(...suggestions('about', words.about(about.name), about.questions));
    } else if (!turns.length) {
      items.push(...suggestions('first', words.intro, words.starters));
    }

    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < NEAR_END;
    patch(items);
    if (atEnd) {
      log.scrollTop = log.scrollHeight;
    }
  };
}
