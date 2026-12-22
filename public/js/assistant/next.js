// The questions offered under an answer. The page picks them, from its own words and lamps, and leaves out those
// already asked. An answer that ends on a question waits for the visitor, so nothing is offered beside it.

import { STRINGS } from '../strings.js';
import { DELIVERY } from './stops.js';
import { WORDS } from './words.js';

const MOST = 2;

// `turn` is the last one, `asked` every question so far, and `nameOf` gives the name of a lamp by its id.
export function nextQuestions(turn, { asked, lang, nameOf }) {
  const last = turn.parts.at(-1);
  if (!last?.text || /[?؟]["»”)*\s]*$/.test(last.text) || turn.parts.some(({ order }) => order)) {
    return [];
  }
  const lamp = turn.stops?.find(({ target }) => target !== DELIVERY)?.target;
  const about = lamp ? STRINGS[lang].lampQuestions(nameOf(lamp)).toReversed() : [];
  return [...about, ...WORDS[lang].starters].filter((question) => !asked.includes(question)).slice(0, MOST);
}
