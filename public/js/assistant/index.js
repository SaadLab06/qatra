// The shop's assistant. It answers on the visitor's own AI account, through AI Connect (sdk/aiconnect.js), and calls
// the tools of /api/mcp. This file puts its parts together:
//
//   conversation.js  asks, answers, stops and keeps the conversation
//   transcript.js    what the messages say happened: words, lamps to show, orders
//   tools.js         the shop's MCP tools and the page's own, show_on_page (stops.js)
//   policy.js        the instructions, and which calls wait for the visitor
//   connection.js    which account answers, and the ways to connect one
//   panel.js         the button, the window and the question box
//   thread.js        draws the conversation, with answer.js and receipt.js
//   walkthrough.js   points at the lamps of an answer

import { AiConnect } from '/vendor/aiconnect.js';
import { visitorId } from '../visitor.js';
import { accountOf } from './connection.js';
import { createConversation } from './conversation.js';
import { el } from './dom.js';
import { createPanel } from './panel.js';
import { POLICY, SYSTEM } from './policy.js';
import { DELIVERY } from './stops.js';
import { subjectOf } from './subject.js';
import { createThread } from './thread.js';
import { createTools } from './tools.js';
import { turnsOf } from './transcript.js';
import { createWalkthrough } from './walkthrough.js';
import { WORDS } from './words.js';

// `lamps` lists `[id, { node, name, price }]`, and `delivery` is the element with the delivery prices: together, all the
// walkthrough can point at. Returns `open(product)`, which opens the assistant, on the subject of a lamp when given one.
export function startAssistant({ lang, siteKey, lamps, delivery, hero }) {
  const words = WORDS[lang];
  const spots = new Map([...lamps, [DELIVERY, { node: delivery, name: words.delivery }]]);
  const rtl = document.documentElement.dir === 'rtl';
  const targets = [...spots.keys()];
  const client = new AiConnect({ siteKey: siteKey || undefined, signInCallback: '/signed-in' });
  let tour = null;
  let about = null;
  let wasBusy = false;
  let hadCard = false;
  let overHero = false;

  function setSubject(product) {
    const subject = subjectOf(product, lang);
    about = subject.about;
    panel.setPlaceholder(subject.placeholder);
  }

  function ask(question) {
    walkthrough.stop();
    if (!conversation.ask(question)) {
      return false;
    }
    setSubject(null);
    draw();
    panel.log.scrollTop = panel.log.scrollHeight;
    panel.focusBox();
    return true;
  }

  const panel = createPanel({
    words,
    rtl,
    onAsk: ask,
    onStop: () => conversation.stop(),
    onClear() {
      walkthrough.stop();
      conversation.clear();
    },
    onLaunch: () => open(),
    onOpen() {
      walkthrough.stop();
      draw();
    },
  });

  const conversation = createConversation({
    client,
    tools: createTools({ url: new URL(`/api/mcp?visitor=${visitorId()}`, window.location.origin), targets }),
    system: SYSTEM,
    policy: POLICY,
    onChange: () => draw(),
  });

  const walkthrough = createWalkthrough({
    lang,
    words: words.tour,
    rtl,
    spots,
    onStep(step, kept) {
      tour = { ...tour, step };
      panel.launcher.classList.add('as-touring');
      showLauncher();
      panel.makeRoom(kept);
      draw();
    },
    onEnd() {
      tour = null;
      panel.launcher.classList.remove('as-touring');
      panel.comeBack();
      showLauncher();
      draw();
      panel.focusBox();
    },
  });

  const thread = createThread({
    log: panel.log,
    lang,
    words,
    client,
    conversation,
    spots,
    onShow(turn, stops) {
      walkthrough.stop();
      tour = { turn, step: 0 };
      walkthrough.start(stops);
    },
    onSuggest: ask,
    onFocusLost: () => panel.focusBox(),
  });

  // The hero has its own button to the assistant, so the round one waits until the hero has gone, unless it has news.
  function showLauncher() {
    panel.launcher.hidden = overHero && !tour && !conversation.busy;
  }

  const link = (label, act) => el('button', { class: 'as-plain', type: 'button', onclick: act }, label);

  // Signing out forgets the conversation too: the next person at this screen may not be the same one.
  function disconnect() {
    void client.disconnect();
    walkthrough.stop();
    conversation.clear();
    panel.focusBox();
  }

  function drawAccount() {
    const { state } = client;
    panel.account.textContent = accountOf(client, words) ?? '';
    const key = state.status === 'noWallet' ? state.activeKey : null;
    const extra = state.status === 'connected' ? link(words.disconnect, disconnect)
      : key ? el('p', { class: 'as-hint' }, `${words.key} `, el('a', { href: key.url, target: '_blank', rel: 'noopener' }, words.deleteKey))
        : null;
    const sign = extra?.textContent ?? '';
    if (panel.foot.dataset.extra !== sign) {
      panel.foot.dataset.extra = sign;
      panel.foot.replaceChildren(panel.foot.firstElementChild, ...extra ? [extra] : []);
    }
  }

  // What a screen reader says: the answer once it is whole, and a card as it appears.
  function speak({ busy, card, messages }) {
    if (card && !hadCard) {
      panel.say(words.receipt.title);
    } else if (wasBusy && !busy) {
      const last = turnsOf(messages, { targets }).at(-1);
      panel.say(last?.parts.map((part) => part.text ?? '').join(' ').trim() ?? '');
    }
    hadCard = Boolean(card);
    wasBusy = busy;
  }

  function draw() {
    const { view } = conversation;
    panel.setBusy(view.busy);
    panel.clear.hidden = !view.messages.length;
    drawAccount();
    showLauncher();
    speak(view);
    panel.setFirst(!view.messages.length);
    thread({ tour, about });
  }

  document.body.append(panel.launcher, panel.node);
  new IntersectionObserver(([entry]) => {
    overHero = entry.intersectionRatio > 0.3;
    showLauncher();
  }, { threshold: 0.3 }).observe(hero);
  draw();

  // Only a lamp's card opens the assistant about that lamp. The hero's button and the round one open it on nothing in
  // particular. The conversation and the words already in the box stay either way.
  function open(product) {
    setSubject(product);
    panel.open();
    draw();
    panel.log.scrollTop = panel.log.scrollHeight;
  }
  return open;
}
