// What the assistant opens about: the lamp whose card was pressed, or nothing in particular.

import { STRINGS } from '../strings.js';
import { WORDS } from './words.js';

// `about` is null without a lamp, and the thread then offers its general questions.
export function subjectOf(product, lang) {
  if (!product) {
    return { about: null, placeholder: WORDS[lang].placeholder };
  }
  const name = product.name[lang];
  return { about: { name, questions: STRINGS[lang].lampQuestions(name) }, placeholder: STRINGS[lang].lampPlaceholder(name) };
}
