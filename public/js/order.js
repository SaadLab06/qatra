// The order page, /order/<ref>, which the assistant links to once an order is placed. It shows the order and asks for
// the name and the phone, which go straight to the shop's API and never through the chat.

import { ORDER_STRINGS } from './order-strings.js';
import { element, priceNode } from './page.js';
import { STRINGS } from './strings.js';
import { visitorId } from './visitor.js';

const HOME = { ar: '/', fr: '/fr', en: '/en' };
const isLang = (value) => Object.hasOwn(ORDER_STRINGS, value ?? '');
const lang = [new URLSearchParams(location.search).get('lang'), localStorage.getItem('qatra:lang')].find(isLang) ?? 'ar';
const words = ORDER_STRINGS[lang];
const ref = decodeURIComponent(location.pathname.split('/').at(-1));
const api = `/api/orders/${encodeURIComponent(ref)}`;
const visitor = visitorId();
const $ = (selector) => document.querySelector(selector);
const show = (state) => { document.body.dataset.state = state; };

function writePage() {
  localStorage.setItem('qatra:lang', lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = words.title(ref);
  document.querySelectorAll('[data-text]').forEach((node) => { node.textContent = words.text[node.dataset.text]; });
  document.querySelectorAll('[data-home]').forEach((link) => { link.href = HOME[lang] + link.dataset.home; });
  document.querySelectorAll('.languages a').forEach((link) => { link.hidden = link.lang === lang; });
}

function lineOf(item) {
  const photo = element('img', { src: `/assets/photos/${item.product_id}-360.webp`, alt: '', width: 120, height: 128, className: 'g2' });
  const about = element(
    'div', {},
    element('h3', {}, item.name[lang]),
    element('small', {}, `${item.quantity} × `, priceNode(item.unit_price_dzd, lang)),
  );
  return element('li', {}, photo, about, element('strong', {}, priceNode(item.line_total_dzd, lang)));
}

function writeOrder(order) {
  $('[data-ref]').textContent = order.ref;
  $('[data-items]').replaceChildren(...order.items.map(lineOf));
  $('[data-subtotal]').replaceChildren(priceNode(order.subtotal_dzd, lang));
  $('[data-delivery]').textContent = words.delivery(order.wilaya[lang], order.method);
  $('[data-fare]').replaceChildren(priceNode(order.delivery_dzd, lang));
  $('[data-total]').replaceChildren(priceNode(order.total_dzd, lang));
  $('[data-days]').textContent = words.arrives(STRINGS[lang].days(order.days));
  show(order.status === 'confirmed' ? 'confirmed' : 'open');
}

// An error of the API lands on the field it names, or under the button.
function showError(code) {
  const field = { invalid_name: 'name', invalid_phone: 'phone' }[code];
  $(`#${field ?? 'form'}-error`).textContent = words.errors[code] ?? words.errors.other;
  if (field) {
    $(`#${field}`).setAttribute('aria-invalid', 'true');
    $(`#${field}`).focus();
  }
}

function clearErrors() {
  document.querySelectorAll('.error').forEach((node) => { node.textContent = ''; });
  document.querySelectorAll('[aria-invalid]').forEach((node) => node.removeAttribute('aria-invalid'));
}

async function confirm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button');
  const { name, phone } = Object.fromEntries(new FormData(form));
  clearErrors();
  button.disabled = true;
  try {
    const response = await fetch(`${api}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitor, name, phone }),
    });
    const answer = await response.json();
    if (response.ok) {
      writeOrder(answer);
      form.reset();
      scrollTo({ top: 0 });
      $('h1[data-when="confirmed"]').focus({ preventScroll: true });
    } else if (answer.code === 'unknown_order') {
      show('missing');
    } else {
      showError(answer.code);
    }
  } catch {
    showError('other');
  } finally {
    button.disabled = false;
  }
}

writePage();
$('form').addEventListener('submit', confirm);
try {
  const response = await fetch(`${api}?visitor=${visitor}`);
  if (response.ok) {
    writeOrder(await response.json());
  } else {
    show(response.status === 404 ? 'missing' : 'failed');
  }
} catch {
  show('failed');
}
