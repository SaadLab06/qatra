// The chats of this tab, newest first: `{ id, at, messages, declined, ending }`, with the time of the last question.

const MOST_CHATS = 10;

export const filed = (chats, chat) => [chat, ...chats.filter(({ id }) => id !== chat.id)]
  .sort((a, b) => b.at - a.at)
  .slice(0, MOST_CHATS);

export const titleOf = ({ messages }) => messages.find(({ role }) => role === 'user').content;

// When a chat was last used: the hour today, the day before that.
export function whenOf(at, lang, now = Date.now()) {
  const same = new Date(at).toDateString() === new Date(now).toDateString();
  const locale = { ar: 'ar-DZ-u-nu-latn', fr: 'fr-DZ', en: 'en-GB' }[lang];
  return new Intl.DateTimeFormat(locale, same ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { day: 'numeric', month: 'short' })
    .format(at);
}
