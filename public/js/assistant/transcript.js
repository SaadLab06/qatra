// The conversation as the SDK's messages, and what the thread shows of it. The messages are the only record: a turn's
// text, stops and orders are read from them, so a page that loads next shows what the model will read.

import { PLACE_ORDER } from './policy.js';
import { readStops, SHOW_TOOL } from './stops.js';

const ORDER_REF = /^QT-[2-9A-HJKMNP-Z]{6}$/;
const FAILED = 'Tool error: '; // how the SDK opens a result that is a failure

// What the model reads for a call that left and never came back. The server may have done it.
export const UNKNOWN = `${FAILED}the connection ended before an answer came, so the outcome of this call is unknown. Do not repeat it unless the customer asks.`;

const resultOf = (messages, id) => messages.find((message) => message.role === 'tool' && message.toolCallId === id);

// The messages of a run that ended before its answer did. Every call keeps a result: a call that started and has none
// reads as unknown, and one that never started leaves its message.
export function settled(added, started) {
  return added.flatMap((message) => {
    if (message.role !== 'assistant' || !message.toolCalls?.length) {
      return [message];
    }
    const lost = message.toolCalls.filter((call) => !resultOf(added, call.id));
    const calls = message.toolCalls.filter((call) => !lost.includes(call) || started.has(call.id));
    if (!calls.length) {
      return [];
    }
    return [
      { ...message, toolCalls: calls },
      ...lost.filter((call) => started.has(call.id))
        .map((call) => ({ role: 'tool', toolCallId: call.id, name: call.name, content: UNKNOWN })),
    ];
  });
}

// What a model reads of the conversation: a question that got neither an answer nor a tool's result is left out, unless
// it is the one being asked.
export function forModel(messages) {
  return messages.filter((message, index) => (
    message.role !== 'user' || index === messages.length - 1 || messages[index + 1].role !== 'user'
  ));
}

function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// The address of an order page, when the tool returned exactly one. Anything else gives no button.
export function orderAddress(result) {
  const order = parsed(result);
  return ORDER_REF.test(order?.ref) && order.order_url === `/order/${order.ref}` ? order.order_url : null;
}

// What became of a call to place_order. `refused` is an answer of the shop, and nothing was ordered.
function orderOutcome(content, declined) {
  if (declined) return 'declined';
  if (content === undefined) return 'pending';
  if (content === UNKNOWN) return 'unknown';
  return orderAddress(content) ? 'placed' : 'refused';
}

// The turns of a conversation: `{ question, parts, stops }`. A part is `{ text }` or `{ order }`, in the order they came.
// `declined` holds the ids of the calls the visitor declined.
export function turnsOf(messages, { targets, declined = [] }) {
  const turns = [];
  for (const message of messages) {
    const turn = turns.at(-1);
    if (message.role === 'user') {
      turns.push({ question: message.content, parts: [], stops: null });
    } else if (message.role === 'assistant' && turn) {
      if (message.content.trim()) {
        turn.parts.push({ text: message.content });
      }
      for (const call of message.toolCalls ?? []) {
        const content = resultOf(messages, call.id)?.content;
        if (call.name === PLACE_ORDER) {
          const outcome = orderOutcome(content, declined.includes(call.id));
          turn.parts.push({
            order: { id: call.id, receipt: call.arguments, outcome, address: outcome === 'placed' ? orderAddress(content) : null },
          });
        } else if (call.name === SHOW_TOOL && content !== undefined && !content.startsWith(FAILED)) {
          turn.stops = readStops(call.arguments, targets);
        }
      }
    }
  }
  return turns;
}

// Whether an earlier call to place_order has an outcome nobody knows, which its next card says.
export const orderUnknown = (messages) => (
  messages.some((message) => message.role === 'tool' && message.name === PLACE_ORDER && message.content === UNKNOWN)
);
