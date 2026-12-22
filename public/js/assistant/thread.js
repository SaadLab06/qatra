// Draws the conversation in the panel's log. Each change gives the whole list of what should be there, and only what
// changed is drawn again, so the rest keeps its place, its focus and its movement.

import { withPageAmounts } from './amounts.js';
import { blocksOf, cleaned, soFar, withLead } from './answer.js';
import { stepOf, waysOf } from './connection.js';
import { el, row, rows } from './dom.js';
import { isCalm } from './motion.js';
import { nextQuestions } from './next.js';
import { createPace } from './pace.js';
import { PLACE_ORDER } from './policy.js';
import { drawAllow, drawOrder } from './receipt.js';
import { orderUnknown, turnsOf } from './transcript.js';
import { failureLine, helpsToSwitch } from './words.js';
import { createWorking } from './working.js';

const MOST_STAGGERED = 6;
const ABOVE = 8;
const UNDER = 20; // the thread's own padding (css/assistant.css)

const runs = (items) => items.map(({ text, bold }) => (bold ? el('strong', {}, text) : text));
const lead = (text) => el('p', { class: 'as-lead' }, text);
const note = (text) => el('p', { class: 'as-note' }, text);

// The words of one line as elements, so that a line can grow by its new words alone, which fade in.
function growWords(line, items) {
  let space = ''; // the end of one run goes with the first word of the next
  const words = items.flatMap(({ text, bold }) => {
    const all = `${space}${text}`;
    space = /\s*$/.exec(all)[0];
    return (all.match(/\s*\S+/g) ?? []).map((word) => ({ word, bold }));
  });
  const same = words.findIndex(({ word, bold }, index) => {
    const old = line.children[index];
    return old?.textContent !== word || (old.localName === 'strong') !== bold;
  });
  const kept = same === -1 ? words.length : same;
  while (line.children.length > kept) {
    line.lastElementChild.remove();
  }
  line.append(...words.slice(kept).map(({ word, bold }) => el(bold ? 'strong' : 'span', { class: 'as-word-in' }, word)));
}

const LISTS = { steps: 'ol', points: 'ul' };
const blockNode = ({ kind }) => (LISTS[kind]
  ? el(LISTS[kind], { class: `as-${kind}` })
  : el('p', { class: kind === 'lead' ? 'as-lead' : 'as-line', dir: 'auto' }));

function drawBlock(block) {
  const node = blockNode(block);
  node.append(...LISTS[block.kind]
    ? block.items.map((item) => el('li', {}, el('span', { dir: 'auto' }, ...runs(item))))
    : runs(block.items[0]));
  return node;
}

// The same block while its words are coming in.
function growBlock(node, { kind, items }) {
  if (!LISTS[kind]) {
    growWords(node, items[0]);
    return;
  }
  items.forEach((item, index) => {
    if (!node.children[index]) {
      node.append(el('li', {}, el('span', { dir: 'auto' })));
    }
    growWords(node.children[index].firstElementChild, item);
  });
}

export function createThread({ log, lang, words, client, conversation, spots, onShow, onSuggest, onFocusLost }) {
  const targets = [...spots.keys()];
  const signs = new WeakMap(); // what each drawn element was drawn from
  const working = createWorking();
  const pace = createPace(() => draw(latest));
  let latest = {};
  let chat = null; // the id of the chat drawn
  let live = null; // the turn answered on this page, whose parts arrive one after the other
  let follows = false; // until the visitor scrolls

  // An item is `{ key, sign, draw }`, `{ key, node }` for an element that draws itself, or `{ key, tag, name, children }`.
  // `grow` changes a drawn element in place. `still` items come without a movement.
  function patch(parent, items, moves) {
    const before = new Map([...parent.children].map((node) => [node.dataset.key, node]));
    let fresh = 0;
    let focusLost = false;
    const nodes = items.map(({ key, sign = '', draw: make, grow, node: own, name, children, still }) => {
      const old = before.get(key);
      let node = old;
      if (children) {
        node = old ?? el('div', { class: name });
        focusLost = patch(node, children, moves) || focusLost;
      } else if (!old || signs.get(old) !== sign) {
        if (old && grow) {
          grow(old);
        } else {
          const held = Boolean(old?.contains(document.activeElement));
          node = own ?? make();
          grow?.(node);
          old?.replaceWith(node);
          const next = held ? node.querySelector('button:not([disabled]), a') : null;
          next?.focus({ preventScroll: true });
          focusLost ||= held && !next;
        }
        signs.set(node, sign);
      }
      node.dataset.key = key;
      if (!old && moves && !children && !still) {
        node.classList.add('as-in');
        node.style.setProperty('--as-order', Math.min(fresh, MOST_STAGGERED));
        fresh += 1;
      }
      before.delete(key);
      return node;
    });
    for (const node of before.values()) {
      focusLost ||= node.contains(document.activeElement);
      node.remove();
    }
    // Only what is new or out of place is put in, since an element put back starts its movement again.
    nodes.forEach((node, index) => {
      if (parent.children[index] !== node) {
        parent.insertBefore(node, parent.children[index] ?? null);
      }
    });
    return focusLost;
  }

  // The lamps an answer found, with the shop's own names, photographs and prices and the model's reasons.
  const drawStops = (stops) => el('ul', { class: 'as-lamps' }, ...stops.map(({ target, note: reason }) => {
    const { name, price, photo } = spots.get(target);
    return el('li', {},
      photo ? el('img', { class: 'g2', src: photo, alt: '', width: 48, height: 48 }) : null,
      el('div', {},
        el('p', { class: 'as-lamp' }, el('strong', {}, name), price ? el('span', { class: 'as-price' }, price) : null),
        el('p', { class: 'as-note', dir: 'auto' }, withPageAmounts(reason, lang))));
  }));

  const drawWays = (ways) => el('div', { class: 'as-ways' }, rows(ways, 'as-go'));
  const workingItem = (line) => {
    working.say(`${line}…`);
    return { key: 'working', node: working.node, still: true };
  };

  // The ways to connect an account, under the question that waits for one.
  function connectItems(ending) {
    const step = stepOf(client, words);
    if (step.busy) {
      return [
        workingItem(step.line),
        ...step.cancel ? [{ key: 'ways', sign: 'cancel', draw: () => drawWays([{ label: words.cancel, act: step.cancel }]) }] : [],
      ];
    }
    const failed = step.line ?? (ending.code ? failureLine(words, ending.code, ending.account) : null);
    const ways = waysOf(client, words);
    return [
      failed
        ? { key: 'end', sign: failed, draw: () => el('p', { class: 'as-line as-bad' }, failed) }
        : { key: 'end', sign: 'waiting', draw: () => el('div', { class: 'as-connect' }, lead(words.waiting), note(words.waitingWhy)) },
      { key: 'ways', sign: JSON.stringify(ways), draw: () => drawWays(ways) },
    ];
  }

  function endingItems(ending) {
    if (ending.kind === 'waiting') {
      return connectItems(ending);
    }
    const stopped = ending.kind === 'stopped';
    const line = stopped ? words.stopped
      : ending.kind === 'guard' ? words.guard[ending.code] : failureLine(words, ending.code, ending.account);
    const others = ending.kind === 'failed' && helpsToSwitch(ending.code)
      ? waysOf(client, words).map((way) => ({ ...way, act: way.act && (() => { conversation.waitForAccount(); return way.act(); }) }))
      : [];
    return [
      { key: 'end', sign: line, draw: () => (stopped ? note(line) : el('p', { class: 'as-line as-bad' }, line)) },
      ...ending.kind === 'guard' ? [] : [{
        key: 'ways', sign: `again ${others.length}`, draw: () => drawWays([{ label: words.retry, act: () => conversation.retry() }, ...others]),
      }],
    ];
  }

  // `live` is on for the turn whose words come in at the pace of pace.js.
  function textItems(text, key, isLive) {
    const whole = cleaned(text, lang);
    const shown = isLive ? pace.shown(key, whole) : whole;
    const done = shown === whole;
    return {
      done,
      items: withLead(blocksOf(done ? whole : soFar(shown), lang)).map((block, index) => ({
        key: `${key}-${index}-${block.kind}`,
        sign: JSON.stringify(block),
        still: isLive,
        ...isLive ? { draw: () => blockNode(block), grow: (node) => growBlock(node, block) } : { draw: () => drawBlock(block) },
      })),
    };
  }

  function orderItems(order, key, { card, again }) {
    const waiting = card?.call.id === order.id ? card : undefined;
    if (order.outcome === 'pending' && !waiting) {
      return []; // on its way: the working line says so
    }
    // The card shows the call as the SDK read it, which is what runs if it is approved.
    const shown = waiting ? { ...order, receipt: waiting.call.arguments } : order;
    return [{ key, sign: `${order.outcome} ${Boolean(waiting)}`, draw: () => drawOrder(shown, words.receipt, lang, { card: waiting, again }) }];
  }

  const askRows = (questions) => rows(questions.map((label) => ({ label, act: () => onSuggest(label) })), 'as-ask');
  const startItem = (key, line, questions) => ({
    key, sign: questions.join('\n'), still: true, draw: () => el('div', { class: 'as-start' }, line, askRows(questions)),
  });

  function turnItem({ question, parts, stops }, turn, { view, last, about, asked, again }) {
    const isLive = last && live === turn;
    const items = [{ key: 'question', sign: question, draw: () => el('p', { class: 'as-question g2', dir: 'auto' }, question) }];
    const latestText = parts.findLastIndex((part) => part.text !== undefined);
    let settled = true; // every word that came is on the page
    parts.forEach((part, index) => {
      if (part.order) {
        items.push(...orderItems(part.order, `${index}`, { card: last ? view.card : null, again }));
        return;
      }
      const drawn = textItems(part.text, `${view.id}-${turn}-${index}`, isLive && index === latestText);
      settled &&= drawn.done;
      items.push(...drawn.items);
    });
    const running = last && view.busy;
    if (settled && !running && stops) {
      items.push(
        { key: 'lamps', sign: JSON.stringify(stops), draw: () => drawStops(stops) },
        { key: 'show', draw: () => el('div', { class: 'as-ways' }, row({ label: words.showMe, act: () => onShow(stops) }, 'as-go')) },
      );
    }
    if (last && settled) {
      const { card, busy, writing, doing, ending } = view;
      if (card && card.call.name !== PLACE_ORDER) {
        items.push({ key: 'allow', sign: card.call.id, draw: () => drawAllow(card, words.doing[card.call.name] ?? card.call.name, words) });
      } else if (busy && !card && !writing) {
        items.push(workingItem(words.doing[doing] ?? words.thinking));
      }
      if (ending) {
        items.push(...endingItems(ending));
      } else if (!busy && !about) {
        const next = nextQuestions({ parts, stops }, { asked, lang, nameOf: (id) => spots.get(id).name });
        if (next.length) {
          items.push({ key: 'next', sign: next.join('\n'), draw: () => el('div', { class: 'as-next' }, askRows(next)) });
        }
      }
    }
    return { key: `turn-${turn}`, name: 'as-turn', children: items };
  }

  // A question goes to the top of the thread and its answer is read from there. What waits for the visitor is brought
  // into view, as far as its own top.
  const lastTurn = () => [...log.querySelectorAll(':scope > .as-turn')].at(-1);

  function follow() {
    const turn = lastTurn();
    if (!follows || !turn) {
      return;
    }
    const topOf = (node) => node.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop - ABOVE;
    const waits = turn.querySelector(':scope > :is(.as-order, [data-key="end"])');
    const goal = Math.min(topOf(waits ?? turn), log.scrollHeight - log.clientHeight);
    if (goal > log.scrollTop + 1) {
      log.scrollTo({ top: goal, behavior: isCalm() ? 'auto' : 'smooth' });
    }
  }
  // A movement plays once, not again when the thread comes back from behind the past chats.
  log.addEventListener('animationend', ({ target }) => target.classList.remove('as-in', 'as-word-in'));
  for (const by of ['wheel', 'touchmove', 'keydown']) {
    log.addEventListener(by, () => { follows = false; }, { passive: true });
  }

  // `about` is the lamp the visitor just asked about.
  function draw({ about } = {}) {
    latest = { about };
    const { view } = conversation;
    const turns = turnsOf(view.messages, { targets, declined: view.declined });
    const other = chat !== view.id;
    if (other) {
      chat = view.id;
      live = null;
      log.replaceChildren();
    }
    if (view.busy) {
      live = turns.length - 1;
    } else if (live !== turns.length - 1) {
      live = null;
    }
    const asked = turns.map(({ question }) => question);
    const again = orderUnknown(view.messages);
    const items = turns.map((turn, index) => turnItem(turn, index, { view, last: index === turns.length - 1, about, asked, again }));
    if (about) {
      items.push(startItem('about', lead(words.about(about.name)), about.questions));
    } else if (!turns.length) {
      const line = el('p', { class: 'as-lead' }, ...words.intro.flatMap((part, index) => [...index ? [' '] : [], el('span', {}, part)]));
      items.push(startItem('first', line, words.starters));
    }
    if (patch(log, items, !other)) {
      onFocusLost();
    }
    follow();
  }

  return {
    draw,
    // The visitor asked: the thread follows the answer. A full thread keeps room under the question for it.
    asked() {
      for (const node of log.querySelectorAll('.as-turn')) {
        node.style.minHeight = '';
      }
      if (log.scrollHeight > log.clientHeight + 1) {
        lastTurn().style.minHeight = `${log.clientHeight - ABOVE - UNDER}px`;
      }
      follows = true;
      follow();
    },
  };
}
