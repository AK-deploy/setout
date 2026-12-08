import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { GeminiProvider } from '../ai/gemini.js';
import type { Provider } from '../ai/provider.js';
import { StandInProvider } from '../ai/standin.js';
import { loadConfig } from '../config.js';
import { FileStore } from '../store.js';
import { buildMcpServer } from './tools.js';

/**
 * The tools over stdio, for a client that starts this as a child process. Same settings, same
 * store and same model as the web server (`server/index.ts`), so it reads the checks that server
 * wrote when both point at one DATA_DIR.
 *
 * stdout carries the protocol and nothing else. Every log line goes to stderr.
 */
function log(event: string, detail: Record<string, unknown> = {}) {
  process.stderr.write(`${JSON.stringify({ time: new Date().toISOString(), event, ...detail })}\n`);
}

const failure = (err: unknown) => (err instanceof Error ? { error: err.message, stack: err.stack } : { error: String(err) });

try {
  const config = loadConfig();
  const store = new FileStore(config.dataDir);
  const provider: Provider = config.geminiApiKey
    ? new GeminiProvider(config.geminiApiKey, config.models, { thinking: config.thinking, concurrency: config.modelConcurrency, attemptMs: { look: config.lookAttemptMs }, log: (event) => log('model call', { modelCall: event }) })
    : new StandInProvider();

  const server = buildMcpServer({ config, store, provider, localFiles: true, log: (message, err) => log(message, failure(err)) });
  const transport = new StdioServerTransport();

  const stop = () => {
    void server.close().finally(() => process.exit(0));
  };
  for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, stop);
  // The client going away is the normal way for this to end.
  process.stdin.on('end', stop);
  process.stdin.on('close', stop);

  await server.connect(transport);
  log('Pramaan MCP server is up on stdio', { mode: provider.mode, model: provider.model, store: store.kind, dataDir: config.dataDir });
} catch (err) {
  log('Pramaan MCP server could not start', failure(err));
  process.exit(1);
}
