// The visitor's id: a random one per tab. The shop's MCP endpoint ties each order to it, and the order page of the
// same tab reads the order with it. It names nobody.

const KEY = 'qatra:visitor';

export function visitorId() {
  let id = sessionStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(KEY, id);
  }
  return id;
}
