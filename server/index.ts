import { type CallLog, GeminiProvider } from './ai/gemini.js';
import type { Provider } from './ai/provider.js';
import { StandInProvider } from './ai/standin.js';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { FileStore } from './store.js';

const config = loadConfig();
const store = new FileStore(config.dataDir);
// The provider is made before the app, so its call log is held until the app's logger exists.
let logCall: (event: CallLog) => void = () => undefined;
const provider: Provider = config.geminiApiKey
  ? new GeminiProvider(config.geminiApiKey, config.models, { thinking: config.thinking, concurrency: config.modelConcurrency, attemptMs: { look: config.lookAttemptMs }, log: (event) => logCall(event) })
  : new StandInProvider();

const app = await buildApp({ config, store, provider });
logCall = (event) => app.log.info({ modelCall: event }, 'model call');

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
app.log.info({ mode: provider.mode, model: provider.model, store: store.kind }, 'Pramaan is up');
