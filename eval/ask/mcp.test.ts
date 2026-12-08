import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { asker } from './index.js';
import { PLATE_TOOL, mcpAsker, readToolResult } from './mcp.js';

// The servers here are stubs: one tool at most, built the way the product builds its own at /mcp
// (one stateless transport for each POST), and nothing of the product is imported.
const servers: Server[] = [];
const picture = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

const READ = {
  outcome: 'cannot_place',
  plate: { status: 'read', model_text: 'WC-350-A', serial_text: 'K24-07731' },
  unit: { tag: 'CH-02' },
  records: { order_line: 'PO 1045 line 3' },
};

async function body(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

type Seen = { args: Record<string, unknown>[]; calls: number };

async function stub(options: { tool?: () => { isError?: boolean; structuredContent: Record<string, unknown> }; mcp?: boolean } = {}): Promise<{ url: string; seen: Seen; requests: string[] }> {
  const seen: Seen = { args: [], calls: 0 };
  const requests: string[] = [];
  const server = createServer((req, res) => {
    void (async () => {
      requests.push(`${req.method} ${req.url}`);
      if (req.url === '/mcp' && req.method === 'POST' && options.mcp !== false) {
        const parsed = await body(req);
        const mcp = new McpServer({ name: 'stub', version: '0.0.0' });
        if (options.tool) {
          mcp.registerTool(
            PLATE_TOOL,
            { description: 'stub', inputSchema: { session_id: z.string(), project_id: z.string(), file_base64: z.string() } },
            (args) => {
              seen.calls += 1;
              seen.args.push(args);
              const out = options.tool!();
              return { content: [{ type: 'text', text: JSON.stringify(out.structuredContent) }], ...out };
            },
          );
        }
        // A build without the plate tool still has others.
        else mcp.registerTool('get_project', { description: 'stub', inputSchema: { project_id: z.string() } }, () => ({ content: [{ type: 'text', text: '{}' }] }));
        const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
        await mcp.connect(transport);
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
        const answer = await transport.handleRequest(new Request(`http://127.0.0.1${req.url}`, { method: 'POST', headers }), { parsedBody: parsed });
        const out: Record<string, string> = {};
        answer.headers.forEach((v, k) => (out[k] = v));
        res.writeHead(answer.status, out).end(Buffer.from(await answer.arrayBuffer()));
        await transport.close();
        await mcp.close();
        return;
      }
      res.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'not_found', message: 'No such route.' }));
    })();
  });
  servers.push(server);
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen, requests };
}

afterEach(async () => {
  for (const s of servers.splice(0)) await new Promise<void>((ok) => s.close(() => ok()));
});

describe('readToolResult', () => {
  it('reads a tool result', () => {
    expect(readToolResult({ structuredContent: READ })).toMatchObject({ kind: 'answer', value: { plate: { status: 'read' } } });
    expect(
      readToolResult({ isError: true, structuredContent: { error: { code: 'model_busy', message: 'x', retry_after_seconds: 60 }, sources: [] } }),
    ).toEqual({ kind: 'error', code: 'model_busy', message: 'x', retryAfterSeconds: 60 });
    expect(readToolResult({ structuredContent: { plate: 7 } })).toMatchObject({ kind: 'error', code: 'bad_shape' });
    expect(readToolResult({ isError: true })).toMatchObject({ kind: 'error', code: 'no_error_given' });
  });
});

describe('mcpAsker', () => {
  it('asks the plate tool over a real MCP connection', async () => {
    const { url, seen } = await stub({ tool: () => ({ structuredContent: READ }) });
    const a = mcpAsker(url);
    expect(await a.canAskPlate()).toEqual({ can: true });
    const got = await a.plate(picture);
    expect(got).toMatchObject({ kind: 'answer', value: { plate: { status: 'read' } } });
    expect(seen.args).toHaveLength(1);
    expect(seen.args[0]).toMatchObject({ project_id: 'plant-sample' });
    expect(typeof seen.args[0]!.session_id).toBe('string');
    expect(Buffer.from(String(seen.args[0]!.file_base64), 'base64')).toEqual(picture);
    expect(Object.keys(seen.args[0]!)).not.toContain('file_path');
    await a.close();

    const bare = await stub();
    const b = mcpAsker(bare.url);
    expect(await b.canAskPlate()).toEqual({ can: false, why: 'This build has no tool check_unit_here.' });
    await b.close();
  });

  it('stops on a tool error that means the build cannot be asked, and files the others as broken', async () => {
    const busy = await stub({ tool: () => ({ isError: true, structuredContent: { error: { code: 'model_busy', message: 'Busy.', retry_after_seconds: 30 } } }) });
    const a = mcpAsker(busy.url);
    expect(await a.plate(picture)).toEqual({ kind: 'stop', why: 'model_busy', message: 'Busy.', retryAfterSeconds: 30 });
    await a.close();

    const odd = await stub({ tool: () => ({ isError: true, structuredContent: { error: { code: 'bad_photo', message: 'Not a photo.' } } }) });
    const b = mcpAsker(odd.url);
    expect(await b.plate(picture)).toMatchObject({ kind: 'broke', error: 'bad_photo', message: 'Not a photo.' });
    await b.close();
  });

  it('sorts a model failure inside the tool by its reason', async () => {
    const reasonCase = (reason: string) => stub({ tool: () => ({ structuredContent: { outcome: null, plate: { status: 'not_assessed', reason } } }) });
    const budget = await reasonCase('budget_reached');
    const a = mcpAsker(budget.url);
    expect(await a.plate(picture)).toMatchObject({ kind: 'stop', why: 'budget_reached' });
    await a.close();

    const slow = await reasonCase('timeout');
    const b = mcpAsker(slow.url);
    expect(await b.plate(picture)).toMatchObject({ kind: 'answer', value: { plate: { status: 'not_assessed', reason: 'timeout' } } });
    await b.close();
  });

  it('stops as unreachable when nothing answers', async () => {
    const { url } = await stub();
    for (const s of servers.splice(0)) await new Promise<void>((ok) => s.close(() => ok()));
    const a = mcpAsker(url);
    expect(await a.canAskPlate()).toMatchObject({ kind: 'stop', why: 'unreachable' });
    expect(await a.plate(picture)).toMatchObject({ kind: 'stop', why: 'unreachable' });
  });
});

describe('asker', () => {
  it('makes no MCP connection for the other questions', async () => {
    const { url, requests } = await stub({ mcp: false });
    const a = asker(url);
    expect(await a.health()).toMatchObject({ kind: 'stop' });
    expect(await a.canAskPlace()).toEqual({ can: false, why: 'This build has no POST /api/place.' });
    await a.close();
    expect(requests.some((r) => r.endsWith('/mcp'))).toBe(false);
  });
});
