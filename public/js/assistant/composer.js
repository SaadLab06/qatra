// The question box: a field with its send disc inside, which is Stop while an answer comes.

import { el, icon } from './dom.js';

const LONGEST_QUESTION = 1000;
const TELL_LEFT_UNDER = 100;
const PHONE_NUMBER = /(?:\p{Nd}[\s.-]?){9}/u;

export function createComposer({ words, onAsk, onStop }) {
  const box = el('textarea', {
    class: 'as-box', rows: '1', maxlength: LONGEST_QUESTION, dir: 'auto', enterkeyhint: 'send',
    'aria-label': words.label, 'aria-describedby': 'as-hint', placeholder: words.placeholder,
  });
  const submit = el('button', { class: 'as-send', type: 'submit' }, icon('send'), icon('stop'));
  const hint = el('p', { class: 'as-hint', id: 'as-hint' });
  const node = el('form', { class: 'as-form' }, el('div', { class: 'as-field g2-box g2-edge' }, box, submit), hint);
  let busy = false;

  function draw() {
    const left = LONGEST_QUESTION - box.value.length;
    hint.textContent = PHONE_NUMBER.test(box.value) ? words.personal : left < TELL_LEFT_UNDER ? words.left(left) : '';
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
    submit.classList.toggle('as-stops', busy);
    submit.setAttribute('aria-label', busy ? words.stop : words.send);
    submit.setAttribute('aria-disabled', !busy && !box.value.trim());
  }

  node.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) {
      onStop();
    } else if (onAsk(box.value)) {
      box.value = '';
      draw();
    } else {
      box.focus({ preventScroll: true });
    }
  });
  box.addEventListener('input', draw);
  box.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!busy) {
        node.requestSubmit();
      }
    }
  });
  draw();

  return {
    node,
    box,
    draw,
    setBusy(next) {
      if (next !== busy) {
        busy = next;
        draw();
      }
    },
  };
}
