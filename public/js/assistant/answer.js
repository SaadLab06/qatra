// Reads an answer into blocks the thread draws: lines, steps and points, with bold names. A model writes a little
// Markdown whatever it is told, so bold and lists are read. Everything else, HTML and links included, stays the
// characters it is.

import { withPageAmounts } from './amounts.js';

const STEP = /^\s*\d{1,2}[.)]\s+/;
const POINT = /^\s*[-*•]\s+/;
const HEADING = /^\s*#{1,6}\s+/;
const BOLD = /\*\*(\S(?:.*?\S)?)\*\*/g;
const ORDER_LINK = /\[([^\]\n]{1,120})\]\((?:https?:\/\/[^\s/()]+)?\/order\/QT-[2-9A-HJKMNP-Z]{6}\)/g;

// The page draws its own button to an order, so a link to one keeps only its words.
const cleaned = (text, lang) => withPageAmounts(text.replace(ORDER_LINK, '$1'), lang);

// The text as runs, `{ text, bold }`.
export function runsOf(line) {
  const runs = [];
  let end = 0;
  for (const match of line.matchAll(BOLD)) {
    if (match.index > end) {
      runs.push({ text: line.slice(end, match.index), bold: false });
    }
    runs.push({ text: match[1], bold: true });
    end = match.index + match[0].length;
  }
  if (end < line.length) {
    runs.push({ text: line.slice(end), bold: false });
  }
  return runs;
}

// `lang` is the page's language, for the look of the amounts.
export function blocksOf(answer, lang) {
  const blocks = [];
  let open = null; // the list or paragraph the next line may join
  for (const line of cleaned(answer, lang).split(/\r?\n/)) {
    const kind = STEP.test(line) ? 'steps' : POINT.test(line) ? 'points' : 'line';
    if (!line.trim()) {
      open = open?.kind === 'line' ? null : open;
    } else if (kind !== 'line') {
      if (open?.kind !== kind) {
        open = { kind, items: [] };
        blocks.push(open);
      }
      open.items.push(runsOf(line.replace(STEP, '').replace(POINT, '').trim()));
    } else if (HEADING.test(line)) {
      open = null;
      blocks.push({ kind: 'line', items: [[{ text: line.replace(HEADING, '').replaceAll('**', '').trim(), bold: true }]] });
    } else {
      open = { kind: 'line', items: [runsOf(line.trim())] };
      blocks.push(open);
    }
  }
  return blocks;
}
