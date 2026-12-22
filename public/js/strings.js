// The words the scripts write, in each language. The words that never change are in the pages of views/.

const arabicDays = (days) => {
  if (days === 1) return 'خلال يوم عمل واحد';
  if (days === 2) return 'خلال يومي عمل';
  return days <= 10 ? `خلال ${days} أيام عمل` : `خلال ${days} يوم عمل`;
};

export const STRINGS = {
  ar: {
    currency: 'دج',
    comma: '، ',
    size: (height, width) => `ارتفاع ${height}، عرض ${width} سم`,
    soldOut: 'نفد حاليًا',
    askAbout: (name) => `اسأل المساعد عن ${name}`,
    lampPlaceholder: (name) => `سؤالك عن ${name}`,
    lampQuestions: (name) => [`أين يُستحسن وضع «${name}»؟`, `كيف يكون ضوء «${name}»؟`, `كم يكلف «${name}» مع التوصيل إلى الجزائر العاصمة؟`],
    days: arabicDays,
    noWilaya: 'لا توجد ولاية بهذا الاسم أو الرقم.',
    faresFailed: 'تعذّر تحميل أسعار التوصيل. أعد تحميل الصفحة بعد قليل.',
    loadFailed: 'تعذّر تحميل المصابيح. أعد تحميل الصفحة بعد قليل.',
  },
  fr: {
    currency: 'DA',
    comma: ', ',
    size: (height, width) => `H ${height} × L ${width} cm`,
    soldOut: 'Épuisée',
    askAbout: (name) => `Interroger l’assistant sur ${name}`,
    lampPlaceholder: (name) => `Votre question sur ${name}`,
    lampQuestions: (name) => [`Dans quelle pièce mettre « ${name} » ?`, `Quelle lumière donne « ${name} » ?`, `Combien coûte « ${name} », livraison à Alger comprise ?`],
    days: (days) => (days === 1 ? 'sous 1 jour ouvré' : `sous ${days} jours ouvrés`),
    noWilaya: 'Aucune wilaya ne porte ce nom ou ce numéro.',
    faresFailed: 'Les prix de livraison n’ont pas pu être chargés. Rechargez la page dans un instant.',
    loadFailed: 'Les lampes n’ont pas pu être chargées. Rechargez la page dans un instant.',
  },
  en: {
    currency: 'DA',
    comma: ', ',
    size: (height, width) => `H ${height} × W ${width} cm`,
    soldOut: 'Sold out',
    askAbout: (name) => `Ask the assistant about ${name}`,
    lampPlaceholder: (name) => `Your question about ${name}`,
    lampQuestions: (name) => [`Which room suits “${name}”?`, `What kind of light does “${name}” give?`, `How much is “${name}”, delivered to Algiers?`],
    days: (days) => (days === 1 ? 'within 1 working day' : `within ${days} working days`),
    noWilaya: 'No wilaya has that name or number.',
    faresFailed: 'The delivery prices could not be loaded. Reload the page in a moment.',
    loadFailed: 'The lamps could not be loaded. Reload the page in a moment.',
  },
};

export const LANGUAGES = Object.keys(STRINGS);

// Arabic and French group digits with a narrow space, as Algerian price tags do. The "ar-DZ" format writes 14.500,
// which many would read as fourteen and a half.
const spaced = new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 });
const DIGITS = { ar: spaced, fr: spaced, en: new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }) };
export const price = (amount, lang) => `${DIGITS[lang].format(amount)}\u00a0${STRINGS[lang].currency}`;
