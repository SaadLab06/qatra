// The page-side tool: the model names lamps to point at, from a list the page fixed, and writes one reason for each.
// A target is only ever compared with that list. It never becomes a selector, an address or markup, and calling the
// tool moves nothing: the walkthrough starts when the visitor presses its button.

export const SHOW_TOOL = 'show_on_page';
export const DELIVERY = 'delivery';
const MOST_STOPS = 4;
const LONGEST_NOTE = 140;

export function showTool(targets) {
  return {
    name: SHOW_TOOL,
    title: 'Point at the page',
    description: 'Offer the customer a short walk through the page they are on, to the lamps you recommend or to the delivery prices. Call it once in an answer that recommends lamps or talks about delivery, before you write that answer. The page lists each stop under your answer with the lamp\'s name, its price and your note, and a button the customer presses to be shown them. Nothing moves until they press it.',
    inputSchema: {
      type: 'object',
      properties: {
        stops: {
          type: 'array',
          minItems: 1,
          maxItems: MOST_STOPS,
          description: 'What to show, in order.',
          items: {
            type: 'object',
            properties: {
              target: { type: 'string', enum: targets, description: `The id of a lamp, or "${DELIVERY}" for the delivery prices.` },
              note: { type: 'string', maxLength: LONGEST_NOTE, description: 'One short reason, in the language the customer writes in, as plain text. Do not repeat the name or the price.' },
            },
            required: ['target', 'note'],
            additionalProperties: false,
          },
        },
      },
      required: ['stops'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  };
}

// The stops of a call as the page uses them, or null when one is not what the tool asks for.
export function readStops(args, targets) {
  const stops = args?.stops;
  if (!Array.isArray(stops) || stops.length < 1 || stops.length > MOST_STOPS) {
    return null;
  }
  const read = stops.map((stop) => {
    const note = typeof stop?.note === 'string' ? stop.note.replace(/[\s\p{Cc}]+/gu, ' ').trim() : '';
    return targets.includes(stop?.target) && note && note.length <= LONGEST_NOTE ? { target: stop.target, note } : null;
  });
  const different = new Set(read.map((stop) => stop?.target)).size === read.length;
  return read.every(Boolean) && different ? read : null;
}
