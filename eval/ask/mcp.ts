// Ask a build the plate question over MCP, with the tool check_unit_here. Nothing is retried here:
// a stop goes back to the runner, which ends the run and says how to resume.
import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';
import { BRAND } from '../../shared/brand.js';
import { PLANT_PROJECT_ID } from '../../shared/place/sample.js';
import { PlateAnswerSchema, type PlateAnswer } from '../core/plate.js';
import { ASK_TIMEOUT_MS, classify, type Asked, type Can, type PlateAsker, type Stop } from './asker.js';

export const PLATE_TOOL = 'check_unit_here';

export type ToolRead =
  | { kind: 'answer'; value: PlateAnswer }
  | { kind: 'error'; code: string; message: string; retryAfterSeconds?: number };

/** A model failure inside the tool is an answer with plate.status 'not_assessed' and a typed reason. These reasons mean the build cannot be asked now. */
const STOP_REASONS: Record<string, Stop['why']> = {
  busy: 'model_busy',
  budget_reached: 'budget_reached',
  billing: 'model_billing',
  auth: 'model_auth',
  no_model: 'no_model',
};

// Wall clock to a tenth of a second; a call that was sent took some time, so never 0.
const oneDecimal = (ms: number) => Math.max(0.1, Math.round(ms / 100) / 10);

export async function connectMcp(url: string): Promise<Client> {
  const client = new Client({ name: `${BRAND.slug}-eval`, version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', url)));
  return client;
}

/** Sort what a tool call returned: the plate answer, or the typed error of the tool. */
export function readToolResult(result: { isError?: boolean; structuredContent?: unknown }): ToolRead {
  const content = result.structuredContent;
  if (result.isError) {
    const e = typeof content === 'object' && content !== null ? (content as { error?: unknown }).error : undefined;
    if (typeof e !== 'object' || e === null) {
      return { kind: 'error', code: 'no_error_given', message: 'The tool gave an error and no reason.' };
    }
    const { code, message, retry_after_seconds: retry } = e as { code?: unknown; message?: unknown; retry_after_seconds?: unknown };
    return {
      kind: 'error',
      code: typeof code === 'string' && code !== '' ? code : 'no_error_given',
      message: typeof message === 'string' ? message : '',
      ...(typeof retry === 'number' ? { retryAfterSeconds: retry } : {}),
    };
  }
  const parsed = PlateAnswerSchema.safeParse(content);
  if (!parsed.success) {
    return { kind: 'error', code: 'bad_shape', message: 'The answer has not the shape of a plate answer.' };
  }
  return { kind: 'answer', value: parsed.data };
}

function isTimeout(err: unknown): boolean {
  if (err instanceof McpError) return err.code === ErrorCode.RequestTimeout;
  const name = typeof err === 'object' && err !== null ? (err as { name?: unknown }).name : undefined;
  return name === 'TimeoutError' || name === 'AbortError';
}

export function mcpAsker(url: string, options: { timeoutMs?: number } = {}): PlateAsker {
  const timeout = options.timeoutMs ?? ASK_TIMEOUT_MS;
  let client: Client | undefined;

  const unreachable = (): Stop => ({ kind: 'stop', why: 'unreachable', message: `The server at ${url} cannot be reached at /mcp.` });

  // One connection for the whole run, made when the first plate question is asked.
  async function connected(): Promise<Client | Stop> {
    if (client) return client;
    try {
      client = await connectMcp(url);
      return client;
    } catch {
      return unreachable();
    }
  }

  return {
    async canAskPlate(): Promise<Can> {
      const c = await connected();
      if ('kind' in c) return c;
      try {
        const { tools } = await c.listTools(undefined, { timeout });
        return tools.some((t) => t.name === PLATE_TOOL) ? { can: true } : { can: false, why: `This build has no tool ${PLATE_TOOL}.` };
      } catch {
        return unreachable();
      }
    },

    async plate(picture): Promise<Asked<PlateAnswer>> {
      const c = await connected();
      if ('kind' in c) return c;
      const started = performance.now();
      let result: Awaited<ReturnType<Client['callTool']>>;
      try {
        result = await c.callTool(
          { name: PLATE_TOOL, arguments: { session_id: randomUUID(), project_id: PLANT_PROJECT_ID, file_base64: picture.toString('base64') } },
          undefined,
          { timeout },
        );
      } catch (err) {
        const seconds = oneDecimal(performance.now() - started);
        if (isTimeout(err)) return { kind: 'broke', seconds, message: `No answer in ${seconds} s.` };
        return unreachable();
      }
      const seconds = oneDecimal(performance.now() - started);
      const read = readToolResult(result as { isError?: boolean; structuredContent?: unknown });
      if (read.kind === 'error') {
        const sorted = classify(0, { error: read.code, message: read.message, ...(read.retryAfterSeconds !== undefined ? { retryAfterSeconds: read.retryAfterSeconds } : {}) });
        if (sorted.kind === 'stop') return sorted;
        // The tool answered no HTTP status; the code and the words are what is kept.
        return { kind: 'broke', seconds, ...(sorted.error !== undefined ? { error: sorted.error } : {}), message: sorted.message };
      }
      const reason = read.value.plate?.status === 'not_assessed' ? read.value.plate.reason : undefined;
      const why = typeof reason === 'string' && Object.hasOwn(STOP_REASONS, reason) ? STOP_REASONS[reason] : undefined;
      if (why !== undefined) {
        return { kind: 'stop', why, message: `The build could not ask its model for the plate (${reason}).` };
      }
      return { kind: 'answer', value: read.value, raw: result.structuredContent, seconds };
    },

    async close() {
      const c = client;
      client = undefined;
      if (c) await c.close().catch(() => undefined);
    },
  };
}
