// The parts of the page's assistant that need no browser: what it reads from a model, and where it puts things.

import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { WALLET_FAILURE_CODES } from '@tensorpass/aiconnect';
import { blocksOf, soFar, withLead } from '../public/js/assistant/answer.js';
import { filed, titleOf, whenOf } from '../public/js/assistant/chats.js';
import { nextQuestions } from '../public/js/assistant/next.js';
import { sceneOf } from '../public/js/assistant/place.js';
import { POLICY } from '../public/js/assistant/policy.js';
import { readStops, SHOW_TOOL, showTool } from '../public/js/assistant/stops.js';
import { subjectOf } from '../public/js/assistant/subject.js';
import { forModel, orderAddress, orderUnknown, settled, turnsOf, UNKNOWN } from '../public/js/assistant/transcript.js';
import { failureLine, failureOf, helpsToSwitch, WORDS } from '../public/js/assistant/words.js';
import { getProduct } from '../src/products.mjs';
import { createShopServer } from '../src/tools.mjs';

const TARGETS = ['goutte', 'nour', 'delivery'];
const asked = (id, name, args = {}, content = '') => ({ role: 'assistant', content, toolCalls: [{ id, name, arguments: args }] });
const result = (id, name, content) => ({ role: 'tool', toolCallId: id, name, content });
const user = (content) => ({ role: 'user', content });
const receipt = { lamps: '2 × Goutte', delivery: 'Oran, à domicile', total: '29 700 DA' };
const placed = JSON.stringify({ ref: 'QT-7K4M9P', order_url: '/order/QT-7K4M9P' });

test('an answer becomes lines, steps, points and bold names', () => {
  assert.deepEqual(blocksOf('Deux lampes :\n\n1. **Nour** douce\n2) Goutte\n- une\n* deux\n## Fin'), [
    { kind: 'line', items: [[{ text: 'Deux lampes :', bold: false }]] },
    { kind: 'steps', items: [[{ text: 'Nour', bold: true }, { text: ' douce', bold: false }], [{ text: 'Goutte', bold: false }]] },
    { kind: 'points', items: [[{ text: 'une', bold: false }], [{ text: 'deux', bold: false }]] },
    { kind: 'line', items: [[{ text: 'Fin', bold: true }]] },
  ]);
});

test('HTML and links in an answer stay characters, but a link to an order keeps only its words', () => {
  const hostile = '<img src=x onerror=alert(1)> [ici](javascript:alert(1)) [là](/order/QT-7K4M9P?x=1)';
  assert.deepEqual(blocksOf(hostile), [{ kind: 'line', items: [[{ text: hostile, bold: false }]] }]);
  assert.equal(blocksOf('Ouvrez [la page](/order/QT-7K4M9P).')[0].items[0][0].text, 'Ouvrez la page.');
});

test('the headline of an answer is its first line, or the first sentence of a paragraph', () => {
  const read = (answer) => withLead(blocksOf(answer, 'en')).map(({ kind, items }) => [kind, items[0].map(({ text }) => text).join('')]);
  assert.deepEqual(read('Two lamps:\n1. Nour'), [['lead', 'Two lamps:'], ['steps', 'Nour']]);
  assert.deepEqual(read('Take **Nour**. It is soft. Good.'), [['lead', 'Take Nour.'], ['line', 'It is soft. Good.']]);
  assert.deepEqual(read('Prenez Nour ! Elle est douce.'), [['lead', 'Prenez Nour !'], ['line', 'Elle est douce.']]);
  assert.deepEqual(read('أي غرفة؟ اختر نور.'), [['lead', 'أي غرفة؟'], ['line', 'اختر نور.']]);
  assert.deepEqual(read('It is 2.5 m long'), [['lead', 'It is 2.5 m long']]);
  assert.deepEqual(read('- Nour'), [['points', 'Nour']]);
  assert.deepEqual(read(''), []);
});

test('an answer still being written shows no half of a mark', () => {
  assert.equal(soFar('Take **Casbah'), 'Take **Casbah**');
  assert.equal(soFar('Take **'), 'Take ');
  assert.equal(soFar('Take **Nour** now'), 'Take **Nour** now');
  assert.equal(soFar('Two lamps:\n1.'), 'Two lamps:');
  assert.equal(soFar('Two lamps:\n1. Nour\n-'), 'Two lamps:\n1. Nour');
  assert.equal(soFar(''), '');
});

test('an amount is shown the way the page writes it, whoever wrote it', () => {
  const read = (answer, lang) => blocksOf(answer, lang)[0].items[0][0].text;
  for (const digits of ['41700', '41 700', '41\u00a0700', '41\u202f700', '41,700', '41.700']) {
    assert.equal(read(`المجموع ${digits} دج.`, 'ar'), 'المجموع 41\u202f700\u00a0دج.', digits);
    assert.equal(read(`Total : ${digits} DA`, 'fr'), 'Total : 41\u202f700\u00a0DA', digits);
    assert.equal(read(`Total: ${digits} DA`, 'en'), 'Total: 41,700\u00a0DA', digits);
  }
  assert.equal(read('Between 9 800 and 14 500 DZD', 'en'), 'Between 9,800 and 14,500\u00a0DZD');
  for (const text of ['42 cm by 18, 2.5 m of cable', '1,250 pieces', 'QT-234567', '0551 234 567']) {
    assert.equal(read(text, 'en'), text);
  }
});

test('without a lamp the assistant opens on its general questions, whatever it was about before', () => {
  for (const lang of ['ar', 'fr', 'en']) {
    const lamp = getProduct('hilal');
    const { about, placeholder } = subjectOf(lamp, lang);
    assert.equal(about.name, lamp.name[lang]);
    assert.ok(placeholder.includes(lamp.name[lang]) && about.questions.every((question) => question.includes(lamp.name[lang])));
    assert.deepEqual(subjectOf(undefined, lang), { about: null, placeholder: WORDS[lang].placeholder });
  }
});

test('each failure of a chat has words that say what to do', () => {
  const expected = {
    provider_unreachable: 'offline',
    account_signed_out: 'signedOut', account_key_invalid: 'signedOut', site_not_connected: 'signedOut', account_removed: 'signedOut',
    account_no_credit: 'noCredit',
    plan_inactive: 'noPlan', plan_budget_spent: 'noPlan', plan_level_not_included: 'noPlan',
    free_used: 'freeOver', free_week_used: 'freeOver', free_busy: 'freeOver', free_refused: 'freeOver',
    account_limit: 'limit', site_busy: 'limit', site_daily_limit: 'limit',
    conversation_too_long: 'tooLong',
    site_tools_failed: 'tools',
    answer_interrupted: 'cut', answer_stopped: 'cut', wallet_stopped: 'cut',
    wallet_locked: 'locked', wallet_not_set_up: 'locked', no_account: 'locked',
    site_declined: 'declined', approval_needed: 'declined',
    wallet_window_closed: 'closed',
    wallet_updated: 'reload',
    provider_refused: 'refused', model_unavailable: 'refused',
    provider_down: 'down',
    wallet_error: 'other',
  };
  // The shop asks for no dictation and sends no image.
  const never = ['site_dictation_limit', 'dictation_unavailable', 'tool_images_unsupported'];
  assert.deepEqual(Object.keys(expected).sort(), WALLET_FAILURE_CODES.filter((code) => !never.includes(code)).sort());
  for (const [code, name] of Object.entries(expected)) {
    assert.equal(failureOf(code), name, code);
    for (const words of Object.values(WORDS)) {
      assert.match(failureLine(words, code), /^\S.*[.]$/, code);
    }
  }
  assert.equal(failureOf(null), 'other');
  assert.ok(['provider_refused', 'model_unavailable', 'wallet_error', null].every(helpsToSwitch));
  assert.ok(!helpsToSwitch('provider_down'));
});

test('an account that refuses is named when it is known, and AI Wallet only when it answered', () => {
  for (const words of Object.values(WORDS)) {
    const line = (account) => failureLine(words, 'provider_refused', account);
    assert.match(line({ name: 'Gemini', wallet: true }), /Gemini.*AI Wallet/);
    assert.match(line({ name: 'OpenRouter', wallet: false }), /OpenRouter/);
    assert.doesNotMatch(line({ name: 'OpenRouter', wallet: false }), /AI Wallet/);
    assert.match(failureLine(words, 'provider_down', { name: 'Gemini', wallet: true }), /Gemini/);
    for (const code of ['provider_refused', 'provider_down']) {
      for (const account of [undefined, {}, { name: '', wallet: true }]) {
        assert.doesNotMatch(failureLine(words, code, account), /undefined|null|^\s|\s\s/);
      }
    }
  }
});

test('the assistant has the same words in every language', () => {
  const shape = (value) => (value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape(value[key])]))
    : Array.isArray(value) ? value.length : typeof value);
  assert.deepEqual(Object.keys(WORDS), ['ar', 'fr', 'en']);
  assert.deepEqual(shape(WORDS.fr), shape(WORDS.ar));
  assert.deepEqual(shape(WORDS.en), shape(WORDS.ar));
});

test('the page takes only the stops it knows', () => {
  const stop = { target: 'nour', note: '  Douce\n et basse ' };
  assert.deepEqual(readStops({ stops: [stop] }, TARGETS), [{ target: 'nour', note: 'Douce et basse' }]);
  const refused = [
    undefined, {}, { stops: [] }, { stops: 'nour' }, { stops: [stop, stop] }, { stops: [null] },
    { stops: [{ target: '#hero, body', note: 'x' }] }, { stops: [{ target: 'nour', note: ' ' }] },
    { stops: [{ target: 'nour', note: 'x'.repeat(141) }] }, { stops: [{ target: 'nour', note: { html: 'x' } }] },
    { stops: Array.from({ length: 5 }, () => stop) },
  ];
  for (const args of refused) {
    assert.equal(readStops(args, TARGETS), null, JSON.stringify(args));
  }
  assert.deepEqual(showTool(TARGETS).inputSchema.properties.stops.items.properties.target.enum, TARGETS);
});

test('only an order the tool returned, at its exact address, gets a button', () => {
  assert.equal(orderAddress(placed), '/order/QT-7K4M9P');
  for (const order_url of ['https://evil.example/order/QT-7K4M9P', '//evil/order/QT-7K4M9P', '/order/QT-7K4M9P?next=x', '/order/QT-ABCDEF', 'javascript:alert(1)']) {
    assert.equal(orderAddress(JSON.stringify({ ref: 'QT-7K4M9P', order_url })), null, order_url);
  }
  assert.equal(orderAddress('Order placed: /order/QT-7K4M9P'), null);
});

test('a turn shows what became of an order', () => {
  const outcome = (content, declined = []) => turnsOf(
    [user('q'), asked('a', 'place_order', receipt), ...content === undefined ? [] : [result('a', 'place_order', content)]],
    { targets: TARGETS, declined },
  )[0].parts[0].order.outcome;
  assert.equal(outcome(undefined), 'pending');
  assert.equal(outcome(placed), 'placed');
  assert.equal(outcome('Tool error: Nothing was ordered.'), 'refused');
  assert.equal(outcome(UNKNOWN), 'unknown');
  assert.equal(outcome('Tool error: the visitor declined', ['a']), 'declined');
  assert.equal(orderUnknown([result('a', 'place_order', UNKNOWN)]), true);
});

test('stops show only when the page accepted the call', () => {
  const stops = [{ target: 'nour', note: 'Douce' }];
  const turn = (content) => turnsOf([user('q'), asked('s', SHOW_TOOL, { stops }), result('s', SHOW_TOOL, content)], { targets: TARGETS })[0];
  assert.deepEqual(turn('Listed.').stops, stops);
  assert.equal(turn('Tool error: Send 1 to 4 stops.').stops, null);
});

test('a run cut short keeps its results, and a call without one reads as unknown', () => {
  const both = { role: 'assistant', content: 'x', toolCalls: [{ id: 'a', name: 'place_order' }, { id: 'b', name: 'get_product' }] };
  assert.deepEqual(settled([both], new Set(['a'])), [
    { ...both, toolCalls: [both.toolCalls[0]] }, result('a', 'place_order', UNKNOWN),
  ]);
  assert.deepEqual(settled([both], new Set()), []);
  const whole = [asked('c', 'get_product'), result('c', 'get_product', '{}')];
  assert.deepEqual(settled(whole, new Set(['c'])), whole);
});

test('a question left without an answer is not sent again with the next one', () => {
  const answered = [user('1'), { role: 'assistant', content: 'a' }];
  assert.deepEqual(forModel([...answered, user('2'), user('3')]), [...answered, user('3')]);
});

test('the tab keeps ten chats, the last used first', () => {
  const chat = (id, at = id) => ({ id, at, messages: [{ role: 'system', content: 's' }, user(`question ${id}`)] });
  const chats = Array.from({ length: 12 }, (_, id) => chat(id)).reduce(filed, []);
  assert.deepEqual(filed(chats, chat(4)), chats, 'opening one again moves nothing');
  assert.deepEqual(chats.map(({ id }) => id), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  assert.deepEqual(filed(chats, chat(4, 20)).map(({ id }) => id), [4, 11, 10, 9, 8, 7, 6, 5, 3, 2]);
  assert.equal(titleOf(chats[0]), 'question 11');
  const now = new Date(2026, 11, 22, 18, 5).getTime();
  assert.equal(whenOf(now, 'en', now), '18:05');
  assert.equal(whenOf(now, 'ar', now), '18:05');
  assert.equal(whenOf(now - 864e5, 'en', now), '21 Dec');
});

test('the page offers new questions, and none beside a question or an order', () => {
  const options = { asked: [], lang: 'en', nameOf: () => 'Nour' };
  const text = (words) => ({ parts: [{ text: words }], stops: null });
  const { starters } = WORDS.en;
  assert.deepEqual(nextQuestions(text('Yes.'), options), starters.slice(0, 2));
  assert.deepEqual(nextQuestions(text('Yes.'), { ...options, asked: [starters[0]] }), starters.slice(1, 3));
  const lamps = nextQuestions({ ...text('Yes.'), stops: [{ target: 'delivery' }, { target: 'nour' }] }, options);
  assert.ok(lamps.length === 2 && lamps.every((question) => question.includes('Nour')));
  assert.deepEqual(nextQuestions(text('Which wilaya?'), options), []);
  assert.deepEqual(nextQuestions(text('أي ولاية؟'), options), []);
  assert.deepEqual(nextQuestions({ parts: [{ order: {} }, { text: 'Done.' }], stops: null }, options), []);
  assert.deepEqual(nextQuestions({ parts: [], stops: null }, options), []);
});

test('every tool has a rule, and only the order waits for the visitor', async () => {
  const [here, there] = InMemoryTransport.createLinkedPair();
  await createShopServer({}).connect(there);
  const client = new Client({ name: 'qatra-test', version: '1.0.0' });
  await client.connect(here);
  const { tools } = await client.listTools();
  const effects = Object.fromEntries(POLICY.rules.map(({ tool, effect }) => [tool, effect]));
  for (const { name, annotations } of [...tools, showTool(TARGETS)]) {
    assert.equal(effects[name], annotations.readOnlyHint ? 'allow' : 'ask', name);
  }
  assert.equal(POLICY.rules.filter(({ effect }) => effect === 'ask').length, 1);
});

test('the card stands on the side the text runs to, under on a phone, and always in view', () => {
  const card = { width: 300, height: 150 };
  const wide = { card, view: { width: 1440, height: 900 }, pageHeight: 4000, target: { x: 600, y: 1500, width: 260, height: 500 } };
  assert.equal(sceneOf({ ...wide, rtl: true }).x, 282);
  assert.equal(sceneOf({ ...wide, rtl: false }).x, 878);
  const phone = { card, view: { width: 375, height: 812 }, pageHeight: 4000, rtl: true };
  for (const target of [{ x: 10, y: 1500, width: 180, height: 420 }, { x: 0, y: 2000, width: 375, height: 1200 }]) {
    const { x, y, scroll } = sceneOf({ ...phone, target });
    assert.ok(x >= 16 && x + 300 <= 375 && y >= scroll + 16 && y + 150 <= scroll + 812, JSON.stringify({ x, y, scroll }));
  }
});

test('the card never covers the lamp it is about, in any column of the page', () => {
  const layouts = [
    { view: { width: 1440, height: 900 }, card: { width: 300, height: 190 }, columns: [32, 381, 730, 1079], width: 329, height: 510 },
    { view: { width: 375, height: 667 }, card: { width: 300, height: 210 }, columns: [20, 195], width: 160, height: 310 },
  ];
  for (const { view, card, columns, width, height } of layouts) {
    for (const x of columns) {
      for (const rtl of [true, false]) {
        const target = { x: x - 8, y: 1200, width: width + 16, height: height + 16 };
        const scene = sceneOf({ target, card, view, rtl, pageHeight: 4000 });
        const apart = scene.x + card.width <= target.x || scene.x >= target.x + target.width || scene.y >= target.y + target.height;
        assert.ok(apart, JSON.stringify({ x, rtl, scene }));
        assert.ok(target.y >= scene.scroll && target.y + target.height <= scene.scroll + view.height, JSON.stringify({ x, scene }));
      }
    }
  }
  // A window too low for both loses the top of the lamp, not its name and price.
  const target = { x: 12, y: 1200, width: 176, height: 464 };
  const { y, scroll } = sceneOf({ target, card: { width: 300, height: 196 }, view: { width: 375, height: 620 }, rtl: false, pageHeight: 4000 });
  assert.ok(y >= target.y + target.height && y + 196 <= scroll + 620, JSON.stringify({ y, scroll }));
});
