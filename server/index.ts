import type { CallLog } from './ai/provider.js';
import { createProvider } from './ai/select.js';
import { BRAND } from '../shared/brand.js';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { FileStore } from './store.js';

let started;
try {
  const config = loadConfig();
  const store = new FileStore(config.dataDir);
  // The provider is made before the app, so its call log is held until the app's logger exists.
  let logCall: (event: CallLog) => void = () => undefined;
  const provider = await createProvider(config, { log: (event) => logCall(event) });

  const app = await buildApp({ config, store, provider });
  logCall = (event) => app.log.info({ modelCall: event }, 'model call');
  started = { config, store, provider, app };
} catch (err) {
  process.stderr.write(`${BRAND.name} could not start: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
}
const { config, store, provider, app } = started;

// Photos and checks are kept for a fixed number of days, then deleted.
const purge = async () => {
  try {
    const cut = new Date(Date.now() - config.retentionDays * 24 * 60 * 60 * 1000);
    const n = await store.purge(cut);
    if (n > 0) app.log.info({ purged: n }, 'retention purge');
  } catch (err) {
    app.log.error({ err }, 'retention purge failed');
  }
};
void purge();
setInterval(purge, 6 * 60 * 60 * 1000).unref();

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ port: config.port, host: config.host });
app.log.info({ mode: provider.mode, model: provider.model, provider: config.provider, store: store.kind, ...(provider.spend ? { spend: provider.spend() } : {}) }, `${BRAND.name} is up`);
