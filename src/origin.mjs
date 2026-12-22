// Whether a request may come from the page that sent it. Adapted from examples/web-components/cors.mjs of
// AI Connect (https://github.com/tensorpass/aiconnect), Copyright TensorPass, Apache-2.0. The example can also open
// its MCP server to other sites. This shop serves its own pages only, so that part is left out.

function hostOf(origin) {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

// True for a page of this server, and for a request with no Origin, such as one from curl or another server. The MCP
// specification asks a server to refuse the others. A proxy in front of the server may change Host, so the
// browser's Sec-Fetch-Site counts as well.
export function originAllowed({ headers }) {
  const { origin, host } = headers;
  return origin === undefined || headers['sec-fetch-site'] === 'same-origin' || hostOf(origin) === host;
}
