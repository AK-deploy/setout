// One asker for a build: the HTTP road for the structure and the place, the MCP road for the plate.
// The MCP connection is made only when a plate question is asked.
import { ASK_TIMEOUT_MS, type Asker } from './asker.js';
import { httpAsker } from './http.js';
import { mcpAsker } from './mcp.js';

export { ASK_TIMEOUT_MS };
export type { Asked, Asker, Can, Stop } from './asker.js';

export function asker(url: string, options: { timeoutMs?: number } = {}): Asker {
  return { ...httpAsker(url, options), ...mcpAsker(url, options) };
}
