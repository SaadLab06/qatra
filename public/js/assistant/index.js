// The shop's assistant. It answers on the visitor's own AI account, through AI Connect (sdk/aiconnect.js), and calls
// the tools of /api/mcp. This file puts its parts together:
//
//   conversation.js  asks, answers, stops, and keeps the chats of the tab (chats.js)
//   transcript.js    what the messages say happened: words, lamps to show, orders
//   tools.js         the shop's MCP tools and the page's own, show_on_page (stops.js)
//   policy.js        the instructions, and which calls wait for the visitor
//   connection.js    which account answers, and the ways to connect one
//   launcher.js      the button
//   panel.js         the window, with its question box (composer.js) and its movements (glide.js, sheet.js)
//   thread.js        draws the conversation, with answer.js, pace.js, working.js, receipt.js and next.js
//   past.js          the past chats, in the thread's place
//   walkthrough.js   points at the lamps of an answer

import { AiConnect } from '/vendor/aiconnect.js';
import { visitorId } from '../visitor.js';
import { createConversation } from './conversation.js';
import { createLauncher } from './launcher.js';
import { createPanel } from './panel.js';
import { createPast } from './past.js';
import { overlap } from './place.js';
import { POLICY, SYSTEM } from './policy.js';
import { DELIVERY } from './stops.js';
import { subjectOf } from './subject.js';
import { createThread } from './thread.js';
import { createTools } from './tools.js';
import { turnsOf } from './transcript.js';
import { createWalkthrough } from './walkthrough.js';
import { WORDS } from './words.js';

// `lamps` lists `[id, { node, name, price, photo }]`, and `delivery` is the element with the delivery prices: together,
// all the walkthrough can point at. Returns `open(product)`, which opens the assistant, on the subject of a lamp when
// given one.
export function startAssistant({ lang, siteKey, lamps, delivery, hero }) {
  const words = WORDS[lang];
  const spots = new Map([...lamps, [DELIVERY, { node: delivery, name: words.delivery }]]);
  const rtl = document.documentElement.dir === 'rtl';
  const targets = [...spots.keys()];
  const client = new AiConnect({ siteKey: siteKey || undefined, signInCallback: '/signed-in' });
  let subject = subjectOf(undefined, lang);
  let touring = false;
  let wasBusy = false;
  let hadCard = false;
  let overHero = true; // until the observer says

  function ask(question) {
    walkthrough.stop();
    if (!conversation.ask(question)) {
      return false;
    }
    subject = subjectOf(undefined, lang);
    draw();
    thread.asked();
    panel.focusBox();
    return true;
  }

  const panel = createPanel({
    words,
    onAsk: ask,
    onStop: () => conversation.stop(),
    onNew() {
      walkthrough.stop();
      subject = subjectOf(undefined, lang);
      conversation.startNew();
    },
    onPast() {
      panel.showPast(past.node);
      past.start();
    },
    onBack: () => panel.showPast(null),
    onOpen: () => walkthrough.stop(),
    onChange: () => drawLauncher(),
  });

  const launcher = createLauncher({
    words,
    rtl,
    onPress: (event) => (panel.isOpen ? panel.close(event.detail === 0) : open()),
  });

  const conversation = createConversation({
    client,
    tools: createTools({ url: new URL(`/api/mcp?visitor=${visitorId()}`, window.location.origin), targets }),
    system: SYSTEM,
    policy: POLICY,
    onChange: () => draw(),
  });

  const past = createPast({
    lang,
    words,
    client,
    conversation,
    onOpen(id) {
      const kept = id === conversation.id;
      conversation.open(id);
      panel.showPast(null, kept);
      panel.focusBox();
    },
    // The next person at this screen may not be the same one, so signing out forgets every chat.
    onDisconnect() {
      void client.disconnect();
      conversation.forgetAll();
      panel.showPast(null);
      panel.focusBox();
    },
  });

  const walkthrough = createWalkthrough({
    lang,
    words: words.tour,
    rtl,
    spots,
    onStep(kept) {
      touring = true;
      panel.stepAside((covered) => kept.some((rectangle) => overlap(covered, rectangle)));
      drawLauncher();
    },
    onEnd() {
      touring = false;
      panel.comeBack();
      drawLauncher();
      if (panel.isOpen) {
        panel.focusBox();
      }
    },
  });

  const thread = createThread({
    log: panel.log,
    lang,
    words,
    client,
    conversation,
    spots,
    onShow(stops) {
      walkthrough.stop();
      walkthrough.start(stops);
    },
    onSuggest: ask,
    onFocusLost: () => panel.focusBox(),
  });

  // The hero has its own button to the assistant, so the round one waits until the hero has gone, unless it has work.
  function drawLauncher() {
    launcher.draw({
      open: panel.isOpen, shown: !overHero || panel.isOpen || touring || conversation.busy, instant: panel.instant,
    });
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
    const asked = view.messages.length > 0;
    panel.draw({ asked, busy: view.busy, placeholder: subject.about || !asked ? subject.placeholder : words.followUp });
    drawLauncher();
    speak(view);
    thread.draw({ about: subject.about });
    past.draw();
  }

  document.body.append(panel.node, launcher.node);
  new IntersectionObserver(([entry]) => {
    overHero = entry.intersectionRatio > 0.3;
    drawLauncher();
  }, { threshold: 0.3 }).observe(hero);
  draw();
  panel.log.scrollTop = panel.log.scrollHeight;

  // Only a lamp's card opens the assistant about that lamp. The hero's button and the round one open it on nothing in
  // particular. The conversation and the words already in the box stay either way.
  function open(product) {
    subject = subjectOf(product, lang);
    draw();
    panel.open();
    if (subject.about) {
      panel.log.scrollTop = panel.log.scrollHeight;
    }
  }
  return open;
}
