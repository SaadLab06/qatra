// A request counter per address over a fixed window.

const MAX_ADDRESSES = 10_000;

export function createLimiter({ limit, windowMs = 60_000, now = Date.now }) {
  const windows = new Map();

  // Counts one request and returns the seconds to wait, 0 when the address is under its limit.
  return function take(address) {
    const time = now();
    const current = windows.get(address);
    if (current && current.endsAt > time) {
      current.count += 1;
      return current.count > limit ? Math.ceil((current.endsAt - time) / 1000) : 0;
    }
    windows.delete(address);
    // The oldest window goes first, so the map stays small whatever comes in.
    if (windows.size >= MAX_ADDRESSES) {
      windows.delete(windows.keys().next().value);
    }
    windows.set(address, { count: 1, endsAt: time + windowMs });
    return 0;
  };
}
