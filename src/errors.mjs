// A request the shop refuses. The message is a sentence for whoever made the call, a page or a model, and says how
// to correct it. `code` lets a page show its own translation,
// and `retryAfter` is the seconds to wait before another try.
export class ShopError extends Error {
  constructor(code, message, status = 400, retryAfter = undefined) {
    super(message);
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}
