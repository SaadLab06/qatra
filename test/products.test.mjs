import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { smallPhoto } from '../public/js/page.js';
import { PRODUCT_TYPES, PRODUCTS, searchProducts } from '../src/products.mjs';

const ids = (args) => searchProducts(args).map((product) => product.id);

test('with no argument, or only words that fit every lamp, the search returns the whole catalogue', () => {
  assert.equal(PRODUCTS.length, 8);
  for (const args of [{}, { query: '' }, { query: 'lampes' }, { query: 'مصابيح' }, { query: 'je cherche une lampe' }]) {
    assert.equal(ids(args).length, 8, JSON.stringify(args));
  }
});

test('the search reads Arabic, French and English, in the singular and the plural', () => {
  const cases = {
    'فانوس': ['casbah', 'bahr'],
    'فوانيس': ['casbah', 'bahr'],
    'lanternes': ['casbah', 'bahr'],
    'lanterns': ['casbah', 'bahr'],
    'أخضر': ['nour'],
    'لمبة خضراء': ['nour'],
    'lampe verte': ['nour'],
    'green lamp': ['nour'],
    'VERTES': ['nour'],
    'étoiles': ['najma'],
    'etoile': ['najma'],
    'نَجْمَة': ['najma'],
    'suspensions': ['goutte', 'nakhla', 'ramla', 'najma'],
    'معلقة': ['goutte', 'nakhla', 'ramla', 'najma'],
    'pendants': ['goutte', 'nakhla', 'ramla', 'najma'],
    'lampe de table': ['nour'],
    'applique murale': ['hilal'],
    'wall light': ['hilal'],
    'للمطبخ': ['ramla'],
    'a hand-blown lamp for my kitchen': ['ramla'],
    'مصباح لغرفة النوم': ['nour', 'hilal'],
    'غرفة المعيشة': ['nakhla', 'najma'],
    'living room': ['nakhla', 'najma'],
    'amber': ['casbah', 'hilal'],
    'ambrée': ['casbah', 'hilal'],
  };
  for (const [query, expected] of Object.entries(cases)) {
    assert.deepEqual(ids({ query }), expected, query);
  }
});

test('a lamp that matches more words comes before the others', () => {
  assert.deepEqual(ids({ query: 'suspension fumée' }), ['ramla']);
});

test('the filters narrow the results, and the price limit is included', () => {
  assert.deepEqual(ids({ type: 'lantern' }), ['casbah', 'bahr']);
  assert.deepEqual(ids({ max_price_dzd: 9800 }), ['casbah', 'hilal']);
  assert.equal(ids({ in_stock_only: true }).includes('najma'), false);
  assert.deepEqual(ids({ query: 'نجمة', in_stock_only: true }), []);
});

test('a query that fits nothing finds nothing', () => {
  assert.deepEqual(ids({ query: 'réfrigérateur' }), []);
  assert.deepEqual(ids({ query: 'ثلاجة' }), []);
  assert.deepEqual(ids({ query: 'fridge' }), []);
});

test('the search words stay out of the public product', () => {
  assert.equal(PRODUCTS.some((product) => 'keywords' in product), false);
});

test('every lamp is described in the three languages', () => {
  for (const product of PRODUCTS) {
    for (const field of ['name', 'kind', 'description', 'colour', 'room']) {
      assert.deepEqual(Object.keys(product[field]), ['ar', 'fr', 'en'], `${product.id} ${field}`);
      assert.equal(Object.values(product[field]).every((text) => text.trim()), true, `${product.id} ${field}`);
    }
    assert.match(product.name.en + product.description.en, /^[\p{Script=Latin}\p{N}\p{P}\s]+$/u, product.id);
  }
});

test('every type has a lamp', () => {
  assert.deepEqual([...new Set(PRODUCTS.map((product) => product.type))].sort(), [...PRODUCT_TYPES].sort());
});

test('every photograph the shop shows is there', async () => {
  const root = new URL('../', import.meta.url);
  const inPublic = (address) => new URL(`public/${address.slice('/assets/'.length)}`, root);
  const written = await Promise.all(['views', 'public/css'].map(async (folder) => {
    const files = await readdir(new URL(`${folder}/`, root));
    return Promise.all(files.map((file) => readFile(new URL(`${folder}/${file}`, root), 'utf8')));
  }));
  const named = written.flat().join('\n').match(/\/assets\/photos\/[\w-]+\.webp/g);
  assert.ok(named.length > 4);
  const lamps = PRODUCTS.flatMap(({ photo }) => [photo, smallPhoto(photo)]);
  for (const photo of new Set([...named, ...lamps])) {
    await assert.doesNotReject(access(inPublic(photo)), photo);
  }
});
