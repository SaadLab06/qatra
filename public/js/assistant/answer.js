// Reads an answer into blocks the thread draws: lines, steps and points, with bold names. A model writes a little
// Markdown whatever it is told, so bold and lists are read. Everything else, HTML and links included, stays the
// characters it is.

import { withPageAmounts } from './amounts.js';

const STEP = /^\s*\d{1,2}[.)]\s+/;
const POINT = /^\s*[-*•]\s+/;
const HEADING = /^\s*#{1,6}\s+/;
const BOLD = /\*\*(\S(?:.*?\S)?)\*\*/g;
const ORDER_LINK = /\[([^\]\n]{1,120})\]\((?:https?:\/\/[^\s/()]+)?\/order\/QT-[2-9A-HJKMNP-Z]{6}\)/g;

const HALF_MARK = /(^|\n)[ \t]*(?:\d{1,2}[.)]?|[-*•]|#{1,6})$/;
// The end of a sentence with more after it. A point after a number or a single letter ends none.
const SENTENCE = /(?:(?<![\s\d.][\p{L}\d]?)\.|[!?؟])["»”)]*\s+(?=\S)/u;

// The page draws its own way to an order, so a link to one keeps only its words. `lang` is the page's language, for
// the look of the amounts.
export const cleaned = (text, lang) => withPageAmounts(text.replace(ORDER_LINK, '$1'), lang);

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

// An answer still being written, cut after a whole word: a list mark with nothing after it waits, and a bold name is
// bold from its first word.
export function soFar(text) {
  const shown = text.replace(HALF_MARK, '$1').trimEnd();
  const line = shown.slice(shown.lastIndexOf('\n') + 1);
  if (line.split('**').length % 2) {
    return shown;
  }
  return shown.endsWith('**') ? shown.slice(0, -2) : `${shown}**`;
}

// The runs of a line cut in two at `end`.
function cutRuns(runs, end) {
  const [before, after] = [[], []];
  let at = 0;
  for (const { text, bold } of runs) {
    const here = Math.min(Math.max(end - at, 0), text.length);
    if (here) before.push({ text: text.slice(0, here), bold });
    if (here < text.length) after.push({ text: text.slice(here), bold });
    at += text.length;
  }
  return [before, after];
}

// The first line of an answer is its headline. When it is a whole paragraph, only its first sentence is.
export function withLead(blocks) {
  const [first, ...rest] = blocks;
  if (first?.kind !== 'line') {
    return blocks;
  }
  const [runs] = first.items;
  const text = runs.map((run) => run.text).join('');
  const end = SENTENCE.exec(text);
  if (!end) {
    return [{ kind: 'lead', items: [runs] }, ...rest];
  }
  const [lead, more] = cutRuns(runs, end.index + end[0].length);
  lead.at(-1).text = lead.at(-1).text.trimEnd();
  return [{ kind: 'lead', items: [lead] }, { kind: 'line', items: [more] }, ...rest];
}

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
