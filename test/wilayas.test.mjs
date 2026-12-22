import assert from 'node:assert/strict';
import test from 'node:test';
import { findWilaya, lookUpWilaya, WILAYAS } from '../src/wilayas.mjs';

const codes = (input) => lookUpWilaya(input).candidates?.map((wilaya) => wilaya.code);

test('there are 58 wilayas, and each is found by its code and by its three names', () => {
  assert.deepEqual(WILAYAS.map((wilaya) => wilaya.code), Array.from({ length: 58 }, (_, index) => index + 1));
  for (const { code, ar, fr, en } of WILAYAS) {
    assert.match(en, /^[\p{Script=Latin}\s'’-]+$/u, String(code));
    for (const input of [code, String(code), ar, fr, en, `${en} Province`, fr.toUpperCase(), `ولاية ${ar}`, `wilaya de ${fr}`]) {
      assert.equal(findWilaya(input).code, code, String(input));
    }
  }
});

test('other spellings give the same wilaya', () => {
  const cases = {
    16: ['Algiers', 'alger', 'الجزائر العاصمة', 'الجزاير', '١٦', '۱۶', '16 - Alger', 'Wilaya d\'Alger'],
    1: ['01', 'ادرار', 'أَدْرَار'],
    31: ['Oran', 'ORAN', 'وهران', 'وهـــران', 'Wahran', 'wilaya d’Oran', '٣١'],
    25: ['constantine', 'قسنطينه', 'Province of Constantine'],
    28: ['M\'Sila', 'Msila', 'M Sila', 'مسيلة', 'المسيله'],
    34: ['bordj-bou-arreridj', 'Bordj Bouarreridj', 'برج بو عريريج', 'BBA'],
    39: ['el oued', 'El-Oued', 'Eloued', 'Oued', 'الوادى'],
    46: ['Ain Temouchent', 'aïn témouchent', 'عين تموشنت'],
    33: ['اليزي', 'إليزى'],
    11: ['تامنغست', 'Tamanghasset'],
    6: ['Bejaia', 'بجايه'],
  };
  for (const [code, inputs] of Object.entries(cases)) {
    for (const input of inputs) {
      assert.equal(lookUpWilaya(input).wilaya?.code, Number(code), input);
    }
  }
});

test('a name that fits several wilayas gives them all and picks none', () => {
  assert.deepEqual(codes('Bordj').sort(), [34, 50]);
  assert.deepEqual(codes('برج').sort(), [34, 50]);
  assert.deepEqual(codes('Aïn').sort(), [44, 46, 53, 54]);
  assert.deepEqual(codes('عين').sort(), [44, 46, 53, 54]);
  assert.deepEqual(codes('16 Oran'), [16, 31]);
});

test('a misspelt name gives the closest wilaya as a candidate, never as the answer', () => {
  assert.equal(codes('Constantin')[0], 25);
  assert.equal(codes('Tlemsen')[0], 13);
  assert.equal(codes('قسنطين')[0], 25);
  assert.throws(() => findWilaya('Constantin'), /25 Constantine \(قسنطينة\)/);
});

test('what is no wilaya gives no candidate', () => {
  for (const input of ['Bab Ezzouar', 'Marseille', '0', '59', '-', '']) {
    assert.deepEqual(codes(input), [], input);
  }
  assert.throws(() => findWilaya('Bab Ezzouar'), { code: 'unknown_wilaya', message: /which wilaya it is in/ });
});

test('English has its own name for Algiers and the French spelling elsewhere', () => {
  const english = (code) => WILAYAS.find((wilaya) => wilaya.code === code).en;
  assert.deepEqual([16, 31, 25, 19].map(english), ['Algiers', 'Oran', 'Constantine', 'Sétif']);
});
