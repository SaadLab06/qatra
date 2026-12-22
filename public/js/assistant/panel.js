// The panel's shell: the round button that opens it, the window with its header, and the question box. The window can
// be dragged by its header or sent to the other side with a button, and keeps its place. On a phone it is a full sheet.

import { el, icon } from './dom.js';
import { EASE, play } from './motion.js';
import { clearPlace, placeOf, pointOf } from './place.js';

const PLACE_KEY = 'qatra:assistant-place';
const LONGEST_QUESTION = 1000;
const TELL_LEFT_UNDER = 100;
const phone = matchMedia('(max-width: 640px)');
const finger = matchMedia('(pointer: coarse)');

function readPlace(fallback) {
  try {
    const { x, y } = JSON.parse(localStorage.getItem(PLACE_KEY));
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : fallback;
  } catch {
    return fallback;
  }
}

const viewSize = () => ({ width: document.documentElement.clientWidth, height: window.innerHeight });

export function createPanel({ words, rtl, onAsk, onStop, onClear, onLaunch, onOpen }) {
  const corner = { x: rtl ? 0 : 1, y: 1 }; // beside the launcher
  let place = readPlace(corner);
  let aside = null; // the place it moved to for a moment, to uncover the page
  let tucked = false;
  let busy = false;
  let opener = null;

  // ---- What it is made of

  const dot = el('span', { class: 'as-dot' });
  const launcher = el('button', { class: 'as-launcher', type: 'button', 'aria-label': words.launch, 'aria-expanded': 'false', hidden: true }, icon('drop'), dot);

  const account = el('p', { class: 'as-account' });
  const button = (name, action) => el('button', { class: 'as-tool', type: 'button', 'aria-label': words[name], title: words[name], onclick: action }, icon(name));
  const clear = button('clear', () => { onClear(); box.focus(); });
  const side = button('side', () => moveTo({ x: place.x < 0.5 ? 1 : 0, y: place.y }));
  const header = el('header', { class: 'as-header', title: words.drag },
    el('div', { class: 'as-names' }, el('h2', { class: 'as-title', id: 'as-title' }, words.title), account),
    clear, side, button('close', () => close()));

  const log = el('div', { class: 'as-log', role: 'log', 'aria-label': words.log, 'aria-live': 'off', tabindex: '0' });
  const spoken = el('p', { class: 'as-spoken', role: 'status' });

  const box = el('textarea', {
    class: 'as-box', rows: '1', maxlength: LONGEST_QUESTION, dir: 'auto', enterkeyhint: 'send',
    'aria-label': words.label, 'aria-describedby': 'as-hint', placeholder: words.placeholder,
  });
  const submit = el('button', { class: 'as-send', type: 'submit' });
  const form = el('form', { class: 'as-form' }, box, submit);
  const hint = el('p', { class: 'as-hint', id: 'as-hint' });
  const foot = el('div', { class: 'as-foot' }, hint);
  const node = el('dialog', { class: 'as-panel', 'aria-labelledby': 'as-title' }, header, log, form, foot, spoken);

  // ---- The question box

  function drawBox() {
    const left = LONGEST_QUESTION - box.value.length;
    hint.textContent = left < TELL_LEFT_UNDER ? words.left(left) : words.hint;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight + 2}px`; // the borders
  }

  function setBusy(next) {
    if (submit.firstChild && next === busy) {
      return;
    }
    busy = next;
    launcher.classList.toggle('as-busy', busy);
    submit.replaceChildren(icon(busy ? 'stop' : 'send'));
    submit.setAttribute('aria-label', busy ? words.stop : words.send);
  }
  setBusy(false);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) {
      onStop();
    } else if (onAsk(box.value)) {
      box.value = '';
      drawBox();
    }
  });
  box.addEventListener('input', drawBox);
  box.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!busy) {
        form.requestSubmit();
      }
    }
  });

  // ---- Its place

  const sizeOf = () => ({ width: node.offsetWidth, height: node.offsetHeight });

  function put(where) {
    const { x, y } = pointOf(where, sizeOf(), viewSize());
    node.style.translate = phone.matches ? 'none' : `${Math.round(x)}px ${Math.round(y)}px`;
  }

  const putNow = () => {
    if (node.open && !tucked) {
      put(aside ?? place);
    }
  };

  function glide(to) {
    const from = node.style.translate;
    put(to);
    void play(node, [{ translate: from }, { translate: node.style.translate }], 300);
  }

  function moveTo(next) {
    place = next;
    aside = null;
    glide(place);
    localStorage.setItem(PLACE_KEY, JSON.stringify(place));
  }

  header.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || phone.matches || event.target.closest('button')) {
      return;
    }
    const at = node.getBoundingClientRect();
    const grip = { x: event.clientX - at.x, y: event.clientY - at.y };
    header.setPointerCapture(event.pointerId);
    node.classList.add('as-dragged');
    const move = ({ clientX, clientY }) => {
      place = placeOf({ x: clientX - grip.x, y: clientY - grip.y }, sizeOf(), viewSize());
      aside = null;
      put(place);
    };
    header.addEventListener('pointermove', move);
    header.addEventListener('lostpointercapture', () => {
      header.removeEventListener('pointermove', move);
      node.classList.remove('as-dragged');
      localStorage.setItem(PLACE_KEY, JSON.stringify(place));
    }, { once: true });
  });

  window.addEventListener('resize', putNow);
  new ResizeObserver(putNow).observe(node);
  // A phone's keyboard covers the page without changing its size, so the sheet follows what stays visible.
  window.visualViewport?.addEventListener('resize', () => {
    node.style.setProperty('--as-visible', `${Math.round(window.visualViewport.height)}px`);
  });

  // ---- Opening and closing

  function show() {
    if (phone.matches) {
      node.showModal();
    } else {
      node.show();
    }
    launcher.setAttribute('aria-expanded', 'true');
    launcher.classList.add('as-away');
    putNow();
  }

  function hide() {
    node.close();
    launcher.setAttribute('aria-expanded', 'false');
    launcher.classList.remove('as-away');
  }

  function open() {
    if (node.open) {
      return;
    }
    opener = document.activeElement;
    tucked = false;
    aside = null;
    show();
    drawBox();
    log.scrollTop = log.scrollHeight;
    void play(node, [{ opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1 }], 140, 'ease-out');
    // On a phone, a focused box would raise the keyboard over the suggestions.
    (finger.matches ? log : box).focus({ preventScroll: true });
    onOpen();
  }

  async function close() {
    const back = opener?.isConnected && opener !== document.body ? opener : launcher;
    await play(node, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.98 }], 110, 'ease-in');
    hide();
    if (back === launcher && launcher.hidden) {
      return;
    }
    back.focus({ preventScroll: true });
  }

  phone.addEventListener('change', () => {
    if (node.open) {
      node.close();
      show();
    }
  });
  launcher.addEventListener('click', onLaunch);
  node.addEventListener('cancel', (event) => { // Escape on the phone's sheet
    event.preventDefault();
    void close();
  });
  node.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      void close();
    }
  });

  // The panel flies into its button, and the button takes it with a small bump.
  async function tuck() {
    tucked = true;
    const to = launcher.getBoundingClientRect();
    const from = node.getBoundingClientRect();
    if (!phone.matches) {
      const x = to.x + to.width / 2 - from.x - from.width / 2;
      const y = to.y + to.height / 2 - from.y - from.height / 2;
      const start = node.style.translate;
      const [startX, startY] = start.split(' ').map(parseFloat);
      await play(node, [
        { translate: start, scale: 1, opacity: 1 },
        { translate: `${startX + x}px ${startY + y}px`, scale: 0.1, opacity: 0 },
      ], 260, 'cubic-bezier(0.5, 0, 0.75, 0)');
    }
    if (tucked) {
      hide();
      void play(launcher, [{ scale: 1 }, { scale: 1.12 }, { scale: 1 }], 220, 'ease-out');
    }
  }

  return {
    node,
    launcher,
    log,
    account,
    foot,
    clear,
    open,
    setBusy,
    get isOpen() {
      return node.open;
    },
    // The first view has little to show, so the window is only as tall as that.
    setFirst(first) {
      if (node.classList.contains('as-first') === first) {
        return;
      }
      const from = node.offsetHeight;
      node.classList.toggle('as-first', first);
      if (node.open && !phone.matches) {
        putNow();
        void play(node, [{ height: `${from}px` }, { height: `${node.offsetHeight}px` }], 240);
      }
    },
    setPlaceholder(text) {
      box.placeholder = text;
    },
    focusBox() {
      (finger.matches ? log : box).focus({ preventScroll: true });
    },
    // Read out by a screen reader, once.
    say(text) {
      spoken.textContent = text;
    },
    // Uncovers rectangles of the window: the panel glides to a free corner, or into its button when none is free.
    makeRoom(kept) {
      if (!node.open || tucked) {
        return;
      }
      const free = phone.matches ? null : clearPlace(aside ?? place, sizeOf(), viewSize(), kept);
      if (!free) {
        void tuck();
      } else if (free !== (aside ?? place)) {
        aside = free;
        glide(free);
      }
    },
    // Back to where it was before makeRoom.
    comeBack() {
      if (tucked) {
        tucked = false;
        aside = null;
        show();
        void play(node, [{ opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1 }], 200, EASE);
      } else if (node.open && aside) {
        aside = null;
        glide(place);
      }
    },
  };
}
