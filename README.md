# Qatra (قطرة)

Qatra, "drop" in Arabic, is a small demo store for hand-blown glass lamps, in Arabic (`/`), French (`/fr`) and English (`/en`). The shop is fictional: the lamps, the prices and the delivery rates are made up, and no order is ever shipped.

It shows [AI Connect](https://github.com/tensorpass/aiconnect) on a site without a framework. The shop's assistant answers on the visitor's own AI account and calls this shop's MCP server to search the lamps, price a delivery and place an order. Its interface is the shop's own, written on the headless core of the SDK, `@tensorpass/aiconnect`.

![The English page: a lit wall lamp, the title and the button to the assistant](docs/qatra-en.webp)

## Run it

Node 24 or later.

```bash
npm install
npm start
```

The shop is on http://127.0.0.1:4710. `npm test` runs the tests. Both first run `npm run build`, which bundles AI Connect for the browser from `sdk/` into `build/` with esbuild. The shop's own scripts are plain modules and are served as they are.

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `4710` | The port |
| `HOST` | `127.0.0.1` | The address to listen on |
| `TENSORPASS_SITE_KEY` | empty | The site key, see below |
| `TRUST_PROXY` | empty | Where the rate limit finds the visitor's address: `1` for the last entry of `X-Forwarded-For`, `cloudflare` for `CF-Connecting-IP`. `1` is only safe behind a proxy that writes this header, and `cloudflare` when nothing but Cloudflare can reach the app. Otherwise a caller can write any address there. |

## Deploy

```bash
docker compose up -d --build
```

The shop is then on http://127.0.0.1:4710, for a reverse proxy on the same machine. [`compose.yaml`](compose.yaml) takes `TENSORPASS_SITE_KEY` and `TRUST_PROXY` from the shell or from a `.env` file beside it, both empty by default. `HOST` and `PORT` are set in the image.

Behind Cloudflare and a second proxy, such as a tunnel into a local one, the last entry of `X-Forwarded-For` is the same proxy for everyone, and all visitors would share one rate limit. Set `TRUST_PROXY=cloudflare` there.

Orders and quotes are in memory, so a restart or a new version loses them.

## How the pieces fit

1. The page makes a random visitor id for the tab and reads the shop's tools at `/api/mcp?visitor=<id>`.
2. The visitor asks for a lamp. Their model calls the tools of `src/tools.mjs`, and the page runs each call.
3. Each MCP request gets its own server and transport, so the endpoint keeps no session.
4. The page and the tools share the same code for the catalogue, the totals and the orders.

| File | Role |
| --- | --- |
| `server.mjs`, `src/app.mjs` | Settings, routes and the MCP endpoint |
| `src/tools.mjs` | The six MCP tools |
| `src/validate.mjs` | Checks arguments against the same schemas the model reads |
| `src/products.mjs`, `src/wilayas.mjs` | The catalogue, the 58 wilayas numbered 1 to 58, and their search |
| `src/orders.mjs`, `src/contact.mjs` | Totals, orders, names and phone numbers |
| `src/quotes.mjs` | The three texts the customer approves, and the quote behind them |
| `src/files.mjs`, `src/security.mjs`, `src/origin.mjs` | Files, headers and origin check |
| `src/limits.mjs`, `src/address.mjs` | The rate limit, and the address it counts |
| `views/` | One page of the shop per language, and the order page, which follows the visitor's language |
| `public/css/`, `public/js/` | The pages' styles and scripts: `base.css` holds the palette, the measures, the curve of every corner and what the pages share |
| `public/photos/` | The photographs, see [their credits](public/photos/CREDITS.md) |
| `public/js/assistant/` | The assistant, see below |
| `sdk/` | What the pages use of AI Connect |

A wilaya is found by its code or by its name in Arabic, French or English. A name that fits several, or a misspelt one, returns the closest names. The server does not pick one, because a wrong wilaya means a wrong price.

## The pages

Each lamp is described as its photograph shows it, and its type, colour and room are what the search reads. Every text of a lamp or a wilaya is `{ ar, fr, en }`.

The hero is a photograph with two effects over it: the panel is refracting glass drawn with WebGL, and a drop of light follows the pointer. Without WebGL the panel is a plain dark tint, and with reduced motion the drop stays away. The photograph has four crops, so the lamp never sits behind the words: right to left, left to right, tablet and phone.

The layout uses logical CSS properties, so one style sheet serves both directions, and no photograph is ever flipped.

## The assistant

`public/js/assistant/index.js` puts these parts together:

| File | Role |
| --- | --- |
| `conversation.js`, `chats.js` | Drive `runConversation` with the guards, Stop and the approval of orders, and keep the last ten chats in `sessionStorage` |
| `transcript.js` | Reads the messages: words, lamps to show, what became of an order |
| `policy.js` | The instructions, and which tools wait for the visitor |
| `tools.js`, `stops.js` | The shop's `McpToolSource` and the page's own tool, `show_on_page`, as one source |
| `connection.js` | The account that answers, and the ways to connect one |
| `launcher.js`, `panel.js`, `composer.js` | The button, the window and the question box |
| `glide.js`, `sheet.js`, `motion.js` | How the window follows the height of what is in it, the sheet of a phone, and the timings |
| `thread.js`, `answer.js`, `receipt.js`, `dom.js` | Draw the conversation |
| `pace.js`, `working.js` | The words of an answer as they come in, and the line that names what the assistant is doing |
| `next.js` | The questions offered under an answer |
| `past.js` | The past chats |
| `walkthrough.js`, `place.js` | Point at the lamps of an answer |
| `words.js` | The words in the three languages, the SDK's failure codes included |

**The visitor types first.** With no account connected, the question stays in the conversation, with the ways to connect one under it: AI Wallet, OpenRouter, and TensorPass when the shop has a site key. It goes out by itself once an account answers.

**The model points, the page decides.** `show_on_page` takes ids from a list the page fixed, with one short reason each. The page checks them, draws the names and prices from its own catalogue, and starts the walkthrough only when the visitor presses the button. A target never becomes a selector or an address.

**Nothing the model writes is markup.** Answers are parsed into lines, lists and bold names, and drawn as text. Links are not drawn. The button to an order comes from the result of `place_order`, when its address is exactly `/order/<ref>`.

**An order whose answer got lost is not sent again silently.** A refusal of the shop comes back as an answer. When a call fails in any other way, the shop may have acted, so the page says that the outcome is unknown, tells the model the same, and warns on the card of the next order.

**Disconnecting forgets every chat.** Until then the tab keeps the last ten, across the languages, and closing it forgets them too. A visitor can open or delete each one.

## What the customer approves is what the server orders

`place_order` is the only tool that changes something. The page has an approval rule for it, so the visitor sees a card and approves or declines each order. The card is drawn from the arguments of the call, the very ones that run if the visitor approves. Product ids and JSON would mean little to a customer, so the arguments are the receipt itself:

```json
{ "lamps": "2 × Goutte", "delivery": "Oran, à domicile", "total": "29 700 DA" }
```

1. `quote_order` prices a basket and returns these three texts as `confirm`, in Arabic, French or English. The server remembers the quote behind them for this visitor, for 30 minutes.
2. `place_order` takes the three texts and nothing else. The server finds the quote they came with and orders that quote. If one lamp, quantity or amount was altered, no quote matches and nothing is ordered.
3. The texts name every lamp, quantity, wilaya and method, so two different baskets never share them. A test compares them for every lamp, wilaya and method.

The comparison ignores what a customer cannot see and a model may change: the kind of space, direction marks and Unicode composition. Stock and prices are read again when the order is placed.

The approval runs in the page, and a script that talks to the MCP server directly never shows a card. It can still order only what was quoted to its own visitor id.

An answer can get lost after the server acted, and the visitor or the model may then ask again. The same order from the same visitor within 60 seconds returns the first order.

## Why the name and phone stay out of the chat

What a visitor types in the chat goes to an AI provider. An order does not need that, so `place_order` returns the address `/order/<ref>`, and the visitor types a name and a phone number on that page. They go straight to this server. No tool returns them, and the server does not log them.

An order can be read only with the visitor id that placed it. The id is random and works like a password for the tab's orders.

## Add a site key

The assistant works without a key for a visitor who has AI Wallet or signs in to OpenRouter. A key adds free answers and the TensorPass sign in, as the [SDK's README](https://github.com/tensorpass/aiconnect#the-site-key) explains. The key is public.

```bash
TENSORPASS_SITE_KEY=tpk_... npm start
```

In Windows Command Prompt, run `set TENSORPASS_SITE_KEY=tpk_...` first, then `npm start`.

The server writes the key into the pages and publishes it at `/.well-known/tensorpass-site.txt`.

## Limits

- Orders are in memory: at most 1000, for 24 hours, and a restart loses them. A real shop would use a database, with a unique constraint against repeated orders.
- Quotes are in memory too: at most 5000, for 30 minutes.
- The rate limits, 120 MCP requests and 20 writes a minute per address, are in memory too. Several processes would need a shared store.
- The delivery rates and delays are samples by zone, not a carrier's. A real shop would read them from its carrier.
- There is no payment, no stock count and no page for the shop's staff.
- The Content-Security-Policy allows inline styles, because the script of the cursor effect adds its stylesheet as a `<style>` element.
- The assistant takes text only: no attached files and no dictation.

## Credits

- The MCP endpoint and the origin check start from the [web components example](https://github.com/tensorpass/aiconnect/tree/main/examples/web-components) of AI Connect, Copyright 2026 TensorPass, Apache-2.0.
- The glass and the cursor effects are Liquid Glass Kit and Light Drop Kit by DivveFlow (@divwitholly).
- The fonts are Reem Kufi, IBM Plex Sans Arabic and Geist, all under the SIL Open Font License, from Fontsource. Geist is the assistant's.
- The photographs are by Will Cook, Edward Howell, Jenn, Nienke Burgers, Alex Ugolkov, Saket Gandhi, Devin Avery, David Gabrić, Daniel Lim and Chirayu Trivedi, on Unsplash. [CREDITS.md](public/photos/CREDITS.md) names the page of each.

The code of this repository is under the [Apache License 2.0](LICENSE). Two things in it are not:

- The photographs stay under the [Unsplash License](https://unsplash.com/license).
- `public/vendor/liquid-glass.js` and `public/vendor/light-drop.js` belong to DivveFlow. The files carry no licence text, and the licence of this project does not cover them. The kits' READMEs say "Free to use in personal and client projects". `liquid-glass.js` has two local changes, in how it loads an image and in the curve of the corners, both marked "Changed for Qatra".
