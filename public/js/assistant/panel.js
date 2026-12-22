// The assistant's window: its paper, its header, the place of the thread and of the past chats, and the question box. It
// stands over its button and opens out of it. On a phone it is a sheet that comes up from the bottom of the screen.

import { createComposer } from './composer.js';
import { el, icon, iconButton } from './dom.js';
import { glideHeight } from './glide.js';
import { finger, isCalm, phone } from './motion.js';
import { dragToClose } from './sheet.js';

const TELL_LATEST_OVER = 160;

export function createPanel({ words, onAsk, onStop, onNew, onPast, onBack, onOpen, onChange }) {
  let open = false;
  let away = false; // folded into its button by the walkthrough, which brings it back
  let instant = false;
  let past = false;
  let chatting = false;
  let opener = null;
  let threadAt = 0; // where the thread was scrolled to, while the past chats are up

  // ---- What it is made of

  const title = el('h2', { class: 'as-title', id: 'as-title', tabindex: '-1' }, words.title);
  const back = iconButton('back', words.back, () => onBack());
  back.hidden = true;
  const history = iconButton('past', words.past, () => onPast());
  const fresh = iconButton('fresh', words.fresh, () => { onNew(); focusBox(); });
  const header = el('header', { class: 'as-header' },
    el('span', { class: 'as-grabber', 'aria-hidden': 'true' }), back, title,
    history, fresh, iconButton('close', words.close, (event) => close(event.detail === 0)));

  const log = el('div', { class: 'as-log', role: 'log', 'aria-label': words.log, 'aria-live': 'off', tabindex: '0' });
  const latest = el('button', {
    class: 'as-latest', type: 'button', 'aria-label': words.latest, tabindex: '-1',
    onclick: () => log.scrollTo({ top: log.scrollHeight, behavior: isCalm() ? 'auto' : 'smooth' }),
  }, icon('latest'));
  const spoken = el('p', { class: 'as-spoken', role: 'status' });
  const middle = el('div', { class: 'as-middle' }, log, latest);

  // The paper is two sheets, its 1px edge under it. Each is clipped at the foot of the window and free to slide.
  const sheet = () => el('i', { class: 'g2' });
  const [rim, paper] = [sheet(), sheet()];
  const shade = el('span', { class: 'as-float' });
  const content = el('div', { class: 'as-content' }, header, middle);
  const composer = createComposer({ words, onAsk, onStop });
  const node = el('section', { class: 'as-panel', id: 'as-panel', role: 'dialog', 'aria-labelledby': 'as-title', inert: true },
    el('div', { class: 'as-paper', 'aria-hidden': 'true' }, shade, el('span', { class: 'as-rim g2' }, rim), el('span', { class: 'as-sheet g2' }, paper)),
    el('div', { class: 'as-clip' }, content), composer.node, spoken);

  glideHeight(node, { content, sheets: [rim, paper], shade });
  dragToClose(node, header, () => close(false));

  // A phone's keyboard covers the page without changing its size, so the sheet stands on it.
  const view = window.visualViewport;
  view?.addEventListener('resize', () => {
    node.style.setProperty('--as-keyboard', `${Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop))}px`);
  });

  log.addEventListener('scroll', () => {
    const shown = log.scrollHeight - log.scrollTop - log.clientHeight > TELL_LATEST_OVER;
    latest.classList.toggle('as-shown', shown);
    latest.tabIndex = shown ? 0 : -1;
  }, { passive: true });

  // ---- Opening and closing

  // The rest of the page rests while the sheet covers it.
  function coverPage() {
    const covers = open && phone.matches;
    node.setAttribute('aria-modal', covers);
    for (const other of document.body.children) {
      if (other !== node && other.localName !== 'script') {
        other.inert = covers;
      }
    }
  }

  function set(next, now) {
    open = next;
    instant = now;
    node.classList.toggle('as-instant', now);
    node.classList.toggle('as-open', next);
    node.inert = !next;
    coverPage();
    onChange();
  }

  // On a phone a focused box would raise the keyboard over the suggestions.
  function focusBox() {
    (finger.matches ? title : composer.box).focus({ preventScroll: true });
  }

  function close(now) {
    if (!open) {
      return;
    }
    const last = opener;
    set(false, now);
    const to = last?.isConnected && last !== document.body ? last : document.querySelector('.as-launcher:not(.as-gone)');
    to?.focus({ preventScroll: true });
  }

  phone.addEventListener('change', coverPage);
  document.addEventListener('keydown', (event) => {
    const { activeElement } = document;
    const here = activeElement === document.body || node.contains(activeElement) || activeElement.matches('.as-launcher');
    if (event.key === 'Escape' && open && here && !event.defaultPrevented) {
      event.preventDefault();
      if (past) {
        onBack();
        history.focus({ preventScroll: true });
      } else {
        close(true);
      }
    }
  });

  return {
    node,
    log,
    close,
    focusBox,
    get isOpen() {
      return open;
    },
    get instant() {
      return instant;
    },
    open() {
      away = false;
      if (open) {
        return;
      }
      opener = document.activeElement;
      onBack(); // it always opens on the thread
      set(true, opener.matches(':focus-visible'));
      composer.draw();
      focusBox();
      onOpen();
    },
    // `asked` once there is a question, `busy` while an answer comes.
    draw({ asked, busy, placeholder }) {
      chatting = asked;
      history.disabled = busy;
      fresh.hidden = !chatting || past;
      composer.setBusy(busy);
      composer.box.placeholder = placeholder;
    },
    // Puts the past chats in the thread's place, or the thread back where it was. `kept` is false for another chat.
    showPast(list, kept = true) {
      const next = Boolean(list);
      if (next === past) {
        return;
      }
      past = next;
      if (past) {
        threadAt = log.scrollTop;
      }
      title.textContent = past ? words.past : words.title;
      header.classList.toggle('as-in-past', past);
      back.hidden = !past;
      history.hidden = past;
      fresh.hidden = past || !chatting;
      composer.node.hidden = past;
      const shown = past ? list : middle;
      content.lastElementChild.replaceWith(shown);
      shown.classList.toggle('as-slides', open && !instant);
      if (!past) {
        log.scrollTop = kept ? threadAt : log.scrollHeight;
      }
    },
    // Read out by a screen reader, once.
    say(text) {
      spoken.textContent = text;
    },
    // Folds into the button while the walkthrough shows what the window covers. It keeps still for anything else.
    stepAside(covers) {
      if (open && covers(node.getBoundingClientRect())) {
        away = true;
        set(false, false);
      }
    },
    comeBack() {
      if (away) {
        away = false;
        set(true, false);
      }
    },
  };
}
