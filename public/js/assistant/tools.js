// The assistant's tools: the shop's MCP server and the one tool of the page, as one source.

import { McpToolSource } from '/vendor/aiconnect.js';
import { PLACE_ORDER } from './policy.js';
import { readStops, SHOW_TOOL, showTool } from './stops.js';
import { UNKNOWN } from './transcript.js';

// How the SDK words a call that went silent.
const WENT_SILENT = 'Tool error: This action was interrupted.';

export function createTools({ url, targets }) {
  const shop = new McpToolSource(url, 'qatra');

  function show(args) {
    if (!readStops(args, targets)) {
      throw new Error(`Send 1 to 4 stops, each once, with a target among ${targets.join(', ')} and a note of at most 140 characters.`);
    }
    return 'The stops are listed under your answer, with a button. Now write one or two sentences that introduce them, without repeating the names, the prices or the notes.';
  }

  // A code of the SDK, by which the thread words the failure (words.js).
  const unreachable = (cause) => Object.assign(new Error('The shop\'s tools could not be read', { cause }), { code: 'site_tools_failed' });

  // The shop's refusals come back as an answer. A call that throws or goes silent may have reached the shop before the
  // connection broke, so its outcome is unknown, and nobody may read it as refused.
  async function placeOrder(args, options) {
    try {
      const result = await shop.callTool(PLACE_ORDER, args, options);
      return String(result).startsWith(WENT_SILENT) ? UNKNOWN : result;
    } catch (error) {
      options?.signal?.throwIfAborted();
      console.error(error);
      return UNKNOWN;
    }
  }

  return {
    async listTools(options) {
      const tools = await shop.listTools(options).catch((error) => { throw unreachable(error); });
      return [...tools, showTool(targets)];
    },
    async callTool(name, args, options) {
      switch (name) {
        case SHOW_TOOL:
          return show(args);
        case PLACE_ORDER:
          return placeOrder(args, options);
        default:
          return shop.callTool(name, args, options);
      }
    },
  };
}
