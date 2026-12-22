// Starts the shop. The settings are environment variables, listed in the README.

import { createApp } from './src/app.mjs';

const { PORT = '4710', HOST = '127.0.0.1', TENSORPASS_SITE_KEY = '', TRUST_PROXY = '' } = process.env;

const app = createApp({ siteKey: TENSORPASS_SITE_KEY, trustProxy: TRUST_PROXY });
app.listen(Number(PORT), HOST, () => console.log(`Qatra on http://${HOST}:${PORT}`));

// Docker stops the container with SIGTERM, Ctrl+C sends SIGINT. The answers under way get five seconds to end.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    app.close();
    setTimeout(() => app.closeAllConnections(), 5000).unref();
  });
}
