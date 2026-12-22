// The conversation: what was asked and answered, and the one answer that may be running. It drives the SDK's
// conversation loop and tells the page after each change. It draws nothing. The chats before it stay in the tab too.

import {
  answeringState, createApprovalMemory, createChatGuard, failureCodeOf, GuardStop, runConversation,
} from '/vendor/aiconnect.js';
import { filed } from './chats.js';
import { forModel, settled } from './transcript.js';

const KEY = 'qatra:chats';
const MOST_STEPS = 8;
const EMPTY = { messages: [], declined: [], ending: null };

// `current` is the id of the chat on screen, which is in `chats` once it holds a question.
function readKept() {
  try {
    const { current, chats } = JSON.parse(sessionStorage.getItem(KEY));
    return { current, chats };
  } catch {
    return { current: 1, chats: [] };
  }
}

// The oldest chats go first when the tab has no more room.
function keep(current, chats) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ current, chats }));
  } catch (error) {
    if (chats.length > 1) {
      keep(current, chats.slice(0, -1));
    } else {
      console.warn('The chat could not be kept for the next page.', error);
    }
  }
}

// Names the account a question goes out on, to tell it from the next one.
function accountKey(state) {
  const answering = answeringState(state);
  return answering && `${answering.account ?? 'wallet'} ${answering.providerName}`;
}

const whenStopped = (signal) => new Promise((resolve, reject) => {
  signal.addEventListener('abort', () => reject(signal.reason), { once: true });
});

export function createConversation({ client, tools, system, policy, onChange }) {
  // `ending` says why the last question has no answer: `{ kind: 'waiting' | 'stopped' | 'failed' | 'guard', code }`,
  // and, once an account failed, `account`: `{ name, wallet }`, as failureLine (words.js) reads it.
  let { current: id, chats } = readKept();
  let { messages, declined, ending, at } = chats.find((chat) => chat.id === id) ?? { ...EMPTY, at: 0 };
  let run = null;
  let refused = null; // the account a waiting question already failed on
  let guard;
  let memory;

  function startOver() {
    guard = createChatGuard();
    guard.remember(messages);
    memory = createApprovalMemory();
  }
  startOver();

  // Kept at every step, since an order placed has happened even if the page goes before the answer ends. A run in
  // progress is kept as the next page would find it: stopped, its unfinished call unknown.
  function save() {
    if (messages.length) {
      chats = filed(chats, run
        ? { id, at, messages: [...messages, ...settled(run.added, run.started)], declined, ending: { kind: 'stopped' } }
        : { id, at, messages, declined, ending });
    }
    keep(id, chats);
  }

  // Puts another chat on screen. The answer that was running stops, and its chat keeps what it had.
  function show(chat) {
    save();
    const current = run;
    run = null;
    current?.controller.abort();
    ({ id, at, messages, declined, ending } = chat);
    startOver();
    changed();
  }
  const blank = () => ({ ...EMPTY, id: Math.max(id, ...chats.map((chat) => chat.id)) + 1, at: 0 });

  function changed() {
    save();
    onChange();
  }

  function end(current, how) {
    if (run !== current) {
      return; // the conversation was cleared meanwhile
    }
    run = null;
    const kept = settled(current.added, current.started);
    // The visitor saw the words of an answer they stopped, so they stay. Those of a failed one go with it.
    if (how?.kind === 'stopped' && current.text.trim()) {
      kept.push({ role: 'assistant', content: current.text });
    }
    messages = [...messages, ...kept];
    ending = how;
    changed();
  }

  function endingOf(error, signal, account) {
    if (signal.aborted) {
      return { kind: 'stopped' };
    }
    if (error instanceof GuardStop) {
      return { kind: 'guard', code: error.stage };
    }
    console.error(error);
    const code = navigator.onLine ? failureCodeOf(error) : 'offline';
    // The account stopped opening: the question waits for the next sign in.
    return answeringState(client.state) ? { kind: 'failed', code, account } : { kind: 'waiting', code, account };
  }

  // Waits for the visitor's answer on the card of a call.
  function askVisitor(current, { call }) {
    return new Promise((resolve) => {
      const close = (answer) => {
        current.card = null;
        resolve(answer);
        changed();
      };
      current.card = { call, approve: () => close('approve'), decline: () => close('decline') };
      changed();
    });
  }

  // The account's session. An answer that asks for tools joins the run as it arrives, and Stop does not wait for an
  // account that is slow to let go.
  const recorded = (session, current) => ({
    providerId: session.providerId,
    model: session.model,
    async chat(request) {
      const response = await Promise.race([session.chat(request), whenStopped(request.signal)]);
      if (response.message.toolCalls?.length) {
        current.added = [...current.added, response.message];
        current.text = '';
        save();
      }
      return response;
    },
  });

  // Answers the last question. After a failure it goes on from the results its tools gave, so none runs twice.
  async function answer() {
    const { session, providerName, account: web } = answeringState(client.state);
    const account = { name: providerName, wallet: !web }; // read now, since a failure can sign it out
    const controller = new AbortController();
    const { signal } = controller;
    const current = { controller, added: [], started: new Set(), text: '', doing: null, card: null };
    run = current;
    ending = null;
    refused = null;
    changed();
    const history = [{ role: 'system', content: system }, ...forModel(messages)];
    try {
      const added = await runConversation({
        session: recorded(session, current),
        messages: history,
        tools,
        maxSteps: MOST_STEPS,
        signal,
        guard: {
          ...guard,
          // Each request carries all the run gained so far, the calls the visitor declined included.
          forModel(sent) {
            current.added = sent.slice(history.length);
            return guard.forModel(sent);
          },
        },
        approval: {
          policy,
          memory,
          ask: (request) => askVisitor(current, request),
          onUpdate(call, { status }) {
            if (status === 'declined' || status === 'expired') {
              declined = [...declined, call.id];
              current.card = null;
              changed();
            }
          },
        },
        onText(delta) {
          if (!signal.aborted) {
            current.text += delta;
            onChange();
          }
        },
        onToolCall(call) {
          current.started.add(call.id);
          current.doing = call.name;
          changed();
        },
        onToolResult(call, content) {
          current.added = [...current.added, { role: 'tool', toolCallId: call.id, name: call.name, content }];
          current.doing = null;
          changed();
        },
      });
      signal.throwIfAborted();
      current.added = added;
      end(current, null);
    } catch (error) {
      end(current, endingOf(error, signal, account));
    }
  }

  const answerOrWait = () => {
    if (answeringState(client.state)) {
      return answer();
    }
    ending = { kind: 'waiting' };
    changed();
    return undefined;
  };

  // A question that waits for an account goes out by itself once one answers.
  client.subscribe((state) => {
    const account = accountKey(state);
    if (!run && ending?.kind === 'waiting' && account && account !== refused) {
      void answer();
    } else {
      onChange();
    }
  });

  return {
    get busy() {
      return run !== null;
    },
    // What the thread draws: the messages, the running answer's included, and what goes on.
    get view() {
      const text = run?.text ? [{ role: 'assistant', content: run.text }] : [];
      return {
        id, messages: [...messages, ...run?.added ?? [], ...text],
        declined, ending, busy: run !== null, writing: text.length > 0, doing: run?.doing ?? null, card: run?.card ?? null,
      };
    },
    get id() {
      return id;
    },
    get chats() {
      return chats;
    },
    ask(question) {
      const content = question.trim();
      if (!content || run) {
        return false;
      }
      messages = [...messages, { role: 'user', content }];
      at = Date.now();
      void answerOrWait();
      return true;
    },
    retry() {
      if (run || !ending) {
        return;
      }
      // The words of a stopped answer give way to the new one.
      if (messages.at(-1).role === 'assistant') {
        messages = messages.slice(0, -1);
      }
      void answerOrWait();
    },
    // The visitor is about to change accounts: a question that failed goes out on the next one.
    waitForAccount() {
      if (!run && ending?.kind === 'failed') {
        ending = { ...ending, kind: 'waiting' };
        refused = accountKey(client.state);
        save();
      }
    },
    stop() {
      run?.controller.abort();
    },
    startNew() {
      show(blank());
    },
    // A question that waited for an account in another chat does not leave by itself: the visitor sends it again.
    open(other) {
      const chat = chats.find((one) => one.id === other);
      if (chat && other !== id) {
        show(chat.ending?.kind === 'waiting' && answeringState(client.state) ? { ...chat, ending: { kind: 'stopped' } } : chat);
      }
    },
    forget(other) {
      if (other === id) {
        show(blank());
      }
      chats = chats.filter((chat) => chat.id !== other);
      changed();
    },
    forgetAll() {
      show(blank());
      chats = [];
      changed();
    },
  };
}
