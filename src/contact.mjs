// The name and the phone number typed on the order page.

import { ShopError } from './errors.mjs';
import { asciiDigits } from './text.mjs';

const MAX_NAME = 80;

// What people put between digits, and the invisible direction marks that come with a number copied from Arabic text.
const SEPARATORS = /[\s().\-\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
// 05, 06 or 07 and 8 digits, or the same after +213 or 00213, with or without the 0.
const MOBILE = /^(?:0|(?:\+|00)2130?)([567]\d{8})$/;

// An Algerian mobile number as +213 and 9 digits, or null.
export function normalisePhone(input) {
  const match = typeof input === 'string' && asciiDigits(input).replace(SEPARATORS, '').match(MOBILE);
  return match ? `+213${match[1]}` : null;
}

export function readContact({ name, phone }) {
  const cleanName = typeof name === 'string' ? name.replace(/[\s\p{C}]+/gu, ' ').trim() : '';
  if (cleanName.length < 2 || cleanName.length > MAX_NAME) {
    throw new ShopError('invalid_name', `The name must have 2 to ${MAX_NAME} characters.`);
  }
  const cleanPhone = normalisePhone(phone);
  if (!cleanPhone) {
    throw new ShopError('invalid_phone', 'The phone must be an Algerian mobile number, such as 0551 23 45 67 or +213 551 23 45 67.');
  }
  return { name: cleanName, phone: cleanPhone };
}
