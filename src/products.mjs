// The catalogue and its search. The shop, the lamps and the prices are fictional.

import { ShopError } from './errors.mjs';
import { fold } from './text.mjs';

// `keywords` helps the search and is not part of the public product: English words, and Arabic or French forms the
// simple stemmer below does not reach, such as broken plurals and feminine colours.
const CATALOGUE = [
  {
    id: 'goutte',
    type: 'pendant',
    photo: '/assets/photos/goutte.webp',
    name: { ar: 'قطرة', fr: 'Goutte', en: 'Drop' },
    kind: { ar: 'مصباح معلّق', fr: 'Suspension', en: 'Pendant' },
    description: {
      ar: 'قطرة طويلة من الزجاج الشفاف، سميكة في أسفلها، تتدلى من حامل معدني أسود. في داخلها لمبة صغيرة ضوؤها دافئ.',
      fr: 'Longue goutte de verre transparent, épaisse à la base, suspendue à une monture en métal noir. Une petite ampoule y donne une lumière chaude.',
      en: 'A long drop of clear glass, thick at the base, hanging from a black metal fitting. A small bulb inside gives a warm light.',
    },
    price_dzd: 14500,
    height_cm: 42,
    width_cm: 18,
    colour: { ar: 'شفاف', fr: 'transparent', en: 'clear' },
    room: { ar: 'غرفة الطعام', fr: 'salle à manger', en: 'dining room' },
    in_stock: true,
    keywords: 'شفافة أكل larme',
  },
  {
    id: 'casbah',
    type: 'lantern',
    photo: '/assets/photos/casbah.webp',
    name: { ar: 'فانوس القصبة', fr: 'Lanterne Casbah', en: 'Casbah Lantern' },
    kind: { ar: 'فانوس', fr: 'Lanterne', en: 'Lantern' },
    description: {
      ar: 'وعاء من الزجاج العنبري بحافة ملفوفة ومقبض معدني أسود لحمله. توضع فيه شمعة صغيرة، ويكفي ضوؤها لطاولة أو رف.',
      fr: 'Pot en verre ambré au bord roulé, avec une anse en métal noir pour le porter. Il reçoit une petite bougie, de quoi éclairer une table ou une étagère.',
      en: 'An amber glass jar with a rolled rim and a black metal handle to carry it by. It holds a small candle, enough light for a table or a shelf.',
    },
    price_dzd: 9800,
    height_cm: 22,
    width_cm: 10,
    colour: { ar: 'عنبري', fr: 'ambre', en: 'amber' },
    room: { ar: 'المدخل', fr: 'entrée', en: 'hallway' },
    in_stock: true,
    keywords: 'orange bougie شمعة entrée',
  },
  {
    id: 'nour',
    type: 'table',
    photo: '/assets/photos/nour.webp',
    name: { ar: 'نور', fr: 'Nour', en: 'Nour' },
    kind: { ar: 'مصباح طاولة', fr: 'Lampe de table', en: 'Table lamp' },
    description: {
      ar: 'قبة من الزجاج الأخضر، بيضاء من الداخل، على عمود من النحاس الأصفر وقاعدة مربعة. ينزل الضوء على الطاولة تحتها مباشرة.',
      fr: 'Dôme en verre vert, blanc à l’intérieur, sur une colonne en laiton et un socle carré. La lumière tombe droit sur la table.',
      en: 'A green glass dome, white on the inside, on a brass column with a square base. The light falls straight onto the table.',
    },
    price_dzd: 12000,
    height_cm: 47,
    width_cm: 25,
    colour: { ar: 'أخضر', fr: 'vert', en: 'green' },
    room: { ar: 'المكتب', fr: 'bureau', en: 'study' },
    in_stock: true,
    keywords: 'خضراء مكتبية office lecture reading قراءة laiton brass نحاس نوم chambre chevet bedroom bedside',
  },
  {
    id: 'hilal',
    type: 'wall',
    photo: '/assets/photos/hilal.webp',
    name: { ar: 'قمر', fr: 'Lune', en: 'Moon' },
    kind: { ar: 'مصباح جداري', fr: 'Applique', en: 'Wall light' },
    description: {
      ar: 'كرة من الزجاج العنبري الشفاف تتدلى من ذراع نحاسية مثبتة على الجدار. ترسم حولها هالة دافئة.',
      fr: 'Globe en verre ambré transparent, suspendu à un bras en laiton fixé au mur. Il pose un halo chaud autour de lui.',
      en: 'A clear amber glass globe hanging from a brass arm fixed to the wall. It throws a warm glow around it.',
    },
    price_dzd: 8600,
    height_cm: 44,
    width_cm: 20,
    colour: { ar: 'عنبري', fr: 'ambre', en: 'amber' },
    room: { ar: 'الممر', fr: 'couloir', en: 'corridor' },
    in_stock: true,
    keywords: 'رواق globe كرة laiton brass نحاس hallway نوم chambre bedroom',
  },
  {
    id: 'nakhla',
    type: 'pendant',
    photo: '/assets/photos/nakhla.webp',
    name: { ar: 'كوكب', fr: 'Planète', en: 'Planet' },
    kind: { ar: 'مصباح معلّق', fr: 'Suspension', en: 'Pendant' },
    description: {
      ar: 'كرة من الزجاج الشفاف، أعلاها مطلي بلون النحاس وعنقها من المعدن اللامع. يظهر في داخلها سلك مضيء ملتف.',
      fr: 'Globe en verre transparent, au sommet miroité couleur cuivre et au col en métal poli. On y voit un filament lumineux enroulé en boucles.',
      en: 'A clear glass globe with a copper-mirrored crown and a polished metal neck. Inside, you can see the glowing filament looped on itself.',
    },
    price_dzd: 28500,
    height_cm: 40,
    width_cm: 26,
    colour: { ar: 'شفاف ونحاسي', fr: 'transparent et cuivre', en: 'clear and copper' },
    room: { ar: 'غرفة الجلوس', fr: 'salon', en: 'living room' },
    in_stock: true,
    keywords: 'شفافة نحاسية كرة صالون معيشة lounge',
  },
  {
    id: 'bahr',
    type: 'lantern',
    photo: '/assets/photos/bahr.webp',
    name: { ar: 'فانوس البحر', fr: 'Lanterne marine', en: 'Sea Lantern' },
    kind: { ar: 'فانوس', fr: 'Lanterne', en: 'Lantern' },
    description: {
      ar: 'زجاجة شفافة داخل إطار من المعدن الداكن تحميها أسلاك رفيعة، مثل فوانيس المراكب. ضوؤها أصفر دافئ.',
      fr: 'Verre transparent dans une monture en métal sombre, protégé par un fil fin, comme les lanternes de bateau. Sa lumière est jaune et chaude.',
      en: 'Clear glass in a dark metal frame, guarded by a thin wire, like the lanterns on boats. Its light is yellow and warm.',
    },
    price_dzd: 17900,
    height_cm: 30,
    width_cm: 15,
    colour: { ar: 'شفاف', fr: 'transparent', en: 'clear' },
    room: { ar: 'الشرفة', fr: 'balcon', en: 'balcony' },
    in_stock: true,
    keywords: 'شفافة مركب bateau boat terrasse terrace شرفة',
  },
  {
    id: 'ramla',
    type: 'pendant',
    photo: '/assets/photos/ramla.webp',
    name: { ar: 'جمرة', fr: 'Braise', en: 'Ember' },
    kind: { ar: 'مصباح معلّق', fr: 'Suspension', en: 'Pendant' },
    description: {
      ar: 'زجاج مدخّن قليلًا، واسع في الوسط ومفتوح من الأسفل، على حامل بلون النحاس. لمبته الطويلة تتوهج مثل الجمر.',
      fr: 'Verre légèrement fumé, large au milieu et ouvert en bas, sur une douille couleur cuivre. Son ampoule allongée rougeoie comme une braise.',
      en: 'Lightly smoked glass, wide in the middle and open at the bottom, on a copper-coloured fitting. Its long bulb glows like an ember.',
    },
    price_dzd: 10500,
    height_cm: 26,
    width_cm: 20,
    colour: { ar: 'مدخّن', fr: 'fumé', en: 'smoked' },
    room: { ar: 'المطبخ', fr: 'cuisine', en: 'kitchen' },
    in_stock: true,
    keywords: 'مدخنة دخان fumée fumées gris grey smoky',
  },
  {
    id: 'najma',
    type: 'pendant',
    photo: '/assets/photos/najma.webp',
    name: { ar: 'نجمة', fr: 'Étoile', en: 'Star' },
    kind: { ar: 'مصباح معلّق', fr: 'Suspension', en: 'Pendant' },
    description: {
      ar: 'زجاج داكن مرشوش بنقاط ذهبية تلمع مثل النجوم حين يُضاء، ومفتوح من الأسفل.',
      fr: 'Verre sombre moucheté d’or, qui brille comme un ciel étoilé une fois allumé. Il est ouvert en bas.',
      en: 'Dark glass flecked with gold that shines like a night sky when it is lit. It is open at the bottom.',
    },
    price_dzd: 21000,
    height_cm: 31,
    width_cm: 18,
    colour: { ar: 'داكن بنقاط ذهبية', fr: 'sombre moucheté d’or', en: 'dark with gold flecks' },
    room: { ar: 'غرفة الجلوس', fr: 'salon', en: 'living room' },
    in_stock: false,
    keywords: 'ذهبية ذهبي نجوم doré gold golden صالون معيشة lounge ciel',
  },
];

const TYPE_WORDS = {
  pendant: 'pendant hanging suspension suspendue lustre معلق تعليق ثريا',
  lantern: 'lantern lanterne فانوس فوانيس',
  table: 'table desk poser طاولة',
  wall: 'wall sconce applique murale mur جداري حائط',
};

export const PRODUCT_TYPES = Object.keys(TYPE_WORDS);
export const PRODUCTS = CATALOGUE.map(({ keywords, ...product }) => product);
export const PRODUCT_IDS = PRODUCTS.map((product) => product.id);
export const HIGHEST_PRICE = Math.max(...PRODUCTS.map((product) => product.price_dzd));

// A light stem: the article, one attached preposition and common endings in Arabic, the plural and feminine
// endings in French, the plural in English. Both the query and the catalogue go through it, so it only has to be consistent.
function stem(word) {
  if (/\p{Script=Arabic}/u.test(word)) {
    return word
      .replace(/^(?:[وبكف]?ال|لل)(?=.{3})|^[وبل](?=.{4})/u, '')
      .replace(/(?<=.{3})(?:ات|ون|ين|ه|ي)$/u, '');
  }
  return word.replace(/(?<=.{3})[sx]$/, '').replace(/(?<=.{3})e$/, '');
}

const stems = (text) => fold(text).split(' ').filter((word) => word.length > 1).map(stem);

// Words every lamp answers to, and the small words of a sentence.
const IGNORED = new Set(stems(`
  lampe luminaire lumiere eclairage verre souffle piece salle couleur pour de la le les un une des du et ou avec dans
  sur en au aux je cherche voudrais veux
  lamp light lighting glass room colour color for the an and or with in of on want my me need please hand blown handmade
  مصباح مصابيح لمبة ضوء إنارة زجاج زجاجي غرفة لون في من على إلى مع عن أو أريد أبحث
`));

const INDEX = CATALOGUE.map(({ keywords, ...product }) => {
  const { name, colour, room, type, description } = product;
  const labels = [name, colour, room].flatMap(Object.values).concat(TYPE_WORDS[type], keywords);
  return { product, strong: stems(labels.join(' ')), weak: stems(Object.values(description).join(' ')) };
});

const sameWord = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

// A word found in the name, the type, the colour or the room counts double: "table" means a table lamp before it
// means a pendant described as hanging over a table.
function scoreOf({ strong, weak }, words) {
  return words.reduce((score, word) => {
    if (strong.some((other) => sameWord(word, other))) {
      return score + 2;
    }
    return weak.some((other) => sameWord(word, other)) ? score + 1 : score;
  }, 0);
}

// The products that match the most words of the query, among those that pass the filters.
export function searchProducts({ query, type, max_price_dzd: maxPrice, in_stock_only: inStockOnly }) {
  const words = stems(query ?? '').filter((word) => !IGNORED.has(word));
  const scored = INDEX
    .filter(({ product }) => (!type || product.type === type)
      && (!maxPrice || product.price_dzd <= maxPrice)
      && (!inStockOnly || product.in_stock))
    .map((entry) => ({ product: entry.product, score: scoreOf(entry, words) }));
  if (!words.length) {
    return scored.map(({ product }) => product);
  }
  const best = Math.max(0, ...scored.map(({ score }) => score));
  return best === 0 ? [] : scored.filter(({ score }) => score === best).map(({ product }) => product);
}

export function getProduct(id) {
  const product = PRODUCTS.find((item) => item.id === id);
  if (!product) {
    throw new ShopError('unknown_product', `There is no product "${id}". The product ids are: ${PRODUCT_IDS.join(', ')}.`);
  }
  return product;
}
