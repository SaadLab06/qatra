// The 58 wilayas numbered 1 to 58, their delivery rates and the lookup that reads a wilaya's name.
// The rates and the delays are samples by zone, made up for this demo. They are no carrier's prices.

import { ShopError } from './errors.mjs';
import { fold } from './text.mjs';

// `days` is the longest delivery time to expect, in working days.
const ZONES = {
  algiers: { home_dzd: 400, desk_dzd: 250, days: 1 },
  near: { home_dzd: 500, desk_dzd: 350, days: 2 },
  north: { home_dzd: 700, desk_dzd: 450, days: 3 },
  steppe: { home_dzd: 900, desk_dzd: 600, days: 5 },
  south: { home_dzd: 1400, desk_dzd: 900, days: 8 },
};

// Code, Arabic name, French name, zone, then other spellings customers and models use.
const ROWS = [
  [1, 'أدرار', 'Adrar', 'south'],
  [2, 'الشلف', 'Chlef', 'north', 'Ech Cheliff'],
  [3, 'الأغواط', 'Laghouat', 'steppe'],
  [4, 'أم البواقي', 'Oum El Bouaghi', 'north'],
  [5, 'باتنة', 'Batna', 'north'],
  [6, 'بجاية', 'Béjaïa', 'north', 'Bougie'],
  [7, 'بسكرة', 'Biskra', 'steppe'],
  [8, 'بشار', 'Béchar', 'south'],
  [9, 'البليدة', 'Blida', 'near'],
  [10, 'البويرة', 'Bouira', 'north'],
  [11, 'تمنراست', 'Tamanrasset', 'south', 'تامنراست', 'تامنغست', 'تمنغست', 'Tamanghasset'],
  [12, 'تبسة', 'Tébessa', 'north'],
  [13, 'تلمسان', 'Tlemcen', 'north'],
  [14, 'تيارت', 'Tiaret', 'north'],
  [15, 'تيزي وزو', 'Tizi Ouzou', 'north'],
  [16, 'الجزائر', 'Alger', 'algiers', 'الجزائر العاصمة', 'Algiers', 'Alger Centre', 'El Djazair', 'Al Jazair'],
  [17, 'الجلفة', 'Djelfa', 'steppe'],
  [18, 'جيجل', 'Jijel', 'north'],
  [19, 'سطيف', 'Sétif', 'north'],
  [20, 'سعيدة', 'Saïda', 'north'],
  [21, 'سكيكدة', 'Skikda', 'north'],
  [22, 'سيدي بلعباس', 'Sidi Bel Abbès', 'north'],
  [23, 'عنابة', 'Annaba', 'north'],
  [24, 'قالمة', 'Guelma', 'north'],
  [25, 'قسنطينة', 'Constantine', 'north', 'Qacentina', 'Ksentina'],
  [26, 'المدية', 'Médéa', 'north'],
  [27, 'مستغانم', 'Mostaganem', 'north'],
  [28, 'المسيلة', 'M’Sila', 'north'],
  [29, 'معسكر', 'Mascara', 'north', 'Mouaskar'],
  [30, 'ورقلة', 'Ouargla', 'steppe'],
  [31, 'وهران', 'Oran', 'north', 'Wahran', 'Ouahran'],
  [32, 'البيض', 'El Bayadh', 'steppe'],
  [33, 'إليزي', 'Illizi', 'south'],
  [34, 'برج بوعريريج', 'Bordj Bou Arréridj', 'north', 'BBA'],
  [35, 'بومرداس', 'Boumerdès', 'near'],
  [36, 'الطارف', 'El Tarf', 'north', 'Et Tarf'],
  [37, 'تندوف', 'Tindouf', 'south'],
  [38, 'تيسمسيلت', 'Tissemsilt', 'north'],
  [39, 'الوادي', 'El Oued', 'steppe', 'واد سوف', 'Oued Souf'],
  [40, 'خنشلة', 'Khenchela', 'north'],
  [41, 'سوق أهراس', 'Souk Ahras', 'north'],
  [42, 'تيبازة', 'Tipaza', 'near', 'تيبازا', 'Tipasa'],
  [43, 'ميلة', 'Mila', 'north'],
  [44, 'عين الدفلى', 'Aïn Defla', 'north'],
  [45, 'النعامة', 'Naâma', 'steppe'],
  [46, 'عين تموشنت', 'Aïn Témouchent', 'north'],
  [47, 'غرداية', 'Ghardaïa', 'steppe'],
  [48, 'غليزان', 'Relizane', 'north', 'Ghelizane', 'Ghilizane'],
  [49, 'تيميمون', 'Timimoun', 'south'],
  [50, 'برج باجي مختار', 'Bordj Badji Mokhtar', 'south'],
  [51, 'أولاد جلال', 'Ouled Djellal', 'steppe'],
  [52, 'بني عباس', 'Béni Abbès', 'south'],
  [53, 'عين صالح', 'In Salah', 'south', 'Ain Salah'],
  [54, 'عين قزام', 'In Guezzam', 'south', 'Ain Guezzam'],
  [55, 'تقرت', 'Touggourt', 'steppe', 'توقرت'],
  [56, 'جانت', 'Djanet', 'south'],
  [57, 'المغير', 'El M’Ghair', 'steppe', 'El Meghaier'],
  [58, 'المنيعة', 'El Meniaa', 'steppe', 'El Menia'],
];

// English writes the wilayas as French does, except where it has its own name.
const ENGLISH = { 16: 'Algiers' };

export const WILAYAS = ROWS.map(([code, ar, fr, zone]) => ({ code, ar, fr, en: ENGLISH[code] ?? fr, ...ZONES[zone] }));

const byCode = new Map(WILAYAS.map((wilaya) => [wilaya.code, wilaya]));
const NAMES = ROWS.flatMap(([code, ar, fr, , ...others]) => [ar, fr, ...others].map((name) => ({ code, name: fold(name) })));

// A folded name as lookup keys: its words joined, with and without the leading article, so "El-Oued", "Eloued" and
// "Oued" are one name.
function keysOf(folded) {
  const bare = folded.replace(/^(?:el|al) /, '').replace(/^ال(?=.{3})/, '');
  return [folded, bare].map((name) => name.replaceAll(' ', ''));
}

const byKey = new Map(NAMES.flatMap(({ code, name }) => keysOf(name).map((key) => [key, code])));

function named(folded) {
  const key = keysOf(folded).find((item) => byKey.has(item));
  return key && byCode.get(byKey.get(key));
}

function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

const MAX_CANDIDATES = 5;
const FURTHEST = 0.34;

// How far a name is from the query: 0 for a name that shares its start or a whole word with it, then the share of
// letters to change.
function distanceTo(query, name) {
  const [a, b] = [query.replaceAll(' ', ''), name.replaceAll(' ', '')];
  if (b.startsWith(a) || (b.length >= 4 && a.startsWith(b)) || name.split(' ').includes(query)) {
    return 0;
  }
  return editDistance(a, b) / Math.max(a.length, b.length);
}

function closest(query) {
  if (query.length < 2) {
    return [];
  }
  const distances = new Map();
  for (const { code, name } of NAMES) {
    distances.set(code, Math.min(distances.get(code) ?? 1, distanceTo(query, name)));
  }
  return [...distances]
    .filter(([, distance]) => distance <= FURTHEST)
    .sort((a, b) => a[1] - b[1])
    .slice(0, MAX_CANDIDATES)
    .map(([code]) => byCode.get(code));
}

// The wilaya a code or a name stands for, or the closest ones when no name matches exactly. It never picks one of
// them itself, since a wrong wilaya is a wrong price and a parcel sent to the wrong town.
export function lookUpWilaya(input) {
  const query = fold(input).replace(/^ولايه /, '').replace(/^(?:wilaya|province)(?: (?:de|d|of))? /, '').replace(/ (?:wilaya|province)$/, '');
  const [, digits, rest] = query.match(/^(\d*) ?(.*)$/);
  const coded = digits ? byCode.get(Number(digits)) : undefined;
  if (!rest) {
    return coded ? { wilaya: coded } : { candidates: [] };
  }
  const match = named(rest);
  if (!digits) {
    return match ? { wilaya: match } : { candidates: closest(rest) };
  }
  // "16 Alger" gives both, which have to agree.
  return match && match === coded
    ? { wilaya: match }
    : { candidates: [...new Set([coded, match].filter(Boolean))] };
}

export function findWilaya(input) {
  const { wilaya, candidates } = lookUpWilaya(input);
  if (wilaya) {
    return wilaya;
  }
  const list = candidates.map(({ code, ar, fr }) => `${code} ${fr} (${ar})`).join(', ');
  throw new ShopError('unknown_wilaya', list
    ? `"${input}" is not the exact name of a wilaya. The closest are: ${list}. Ask the customer which one, then send its code.`
    : `"${input}" is not a wilaya. It may be a town: ask the customer which wilaya it is in, then send its code (1 to 58) or its name.`);
}
