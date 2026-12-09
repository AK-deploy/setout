import type { CallLog } from './ai/provider.js';
import { createProvider } from './ai/select.js';
import { BRAND } from '../shared/brand.js';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { purgeIfDue } from './retention.js';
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

// What is stored is kept for a fixed number of days, then deleted. The purge is asked for at start
// and every hour, and runs at most once a day (server/retention.ts): a start does not walk the data.
const purge = async () => {
  try {
    const done = await purgeIfDue({ store, dataDir: config.dataDir, retentionDays: config.retentionDays });
    if (done.ran) app.log.info({ purged: done.purged }, 'retention purge');
  } catch (err) {
    app.log.error({ err }, 'retention purge failed');
  }
};
void purge();
setInterval(purge, 60 * 60 * 1000).unref();

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ port: config.port, host: config.host });
app.log.info({ mode: provider.mode, model: provider.model, provider: config.provider, store: store.kind, ...(provider.spend ? { spend: provider.spend() } : {}) }, `${BRAND.name} is up`);
