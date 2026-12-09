import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { BRAND } from '../../shared/brand.js';
import { createProvider } from '../ai/select.js';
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
  const provider = await createProvider(config, { log: (event) => log('model call', { modelCall: event }) });

  const server = buildMcpServer({ config, store, provider, localFiles: true, allProjects: true, log: (message, err) => log(message, failure(err)) });
  const transport = new StdioServerTransport();

  const stop = () => {
    void server.close().finally(() => process.exit(0));
  };
  for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, stop);
  // The client going away is the normal way for this to end.
  process.stdin.on('end', stop);
  process.stdin.on('close', stop);

  await server.connect(transport);
  log(`${BRAND.name} MCP server is up on stdio`, { mode: provider.mode, model: provider.model, store: store.kind, dataDir: config.dataDir });
} catch (err) {
  log(`${BRAND.name} MCP server could not start`, failure(err));
  process.exit(1);
}
