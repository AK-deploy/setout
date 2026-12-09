import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { BRAND } from '../../shared/brand.js';
import { DEMO_SPEC } from '../../shared/demo.js';
import { buildApp } from '../app.js';
import { MemoryStore } from '../store.js';
import { testConfig } from '../testing.js';
import { SESSION, call, postCheck, scripted } from './testing.js';

process.env.NODE_ENV = 'test';

const closers: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

async function build(env: Record<string, string> = {}): Promise<FastifyInstance> {
  const app = await buildApp({ config: testConfig(env), store: new MemoryStore(), provider: scripted() });
  closers.push(() => app.close());
  return app;
}

/** A real MCP client talking to the app over a real socket. */
async function connect(app: FastifyInstance): Promise<Client> {
  await app.listen({ port: 0, host: '127.0.0.1' });
  const { port } = app.server.address() as AddressInfo;
  const client = new Client({ name: `${BRAND.slug}-http-tests`, version: '0.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
  closers.push(() => client.close());
  return client;
}

const rpc = (app: FastifyInstance, body: unknown, headers: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url: '/mcp', payload: body as object, headers: { accept: 'application/json, text/event-stream', 'content-type': 'application/json', ...headers } });

const initialize = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'raw', version: '0' } } };
const askCall = (id: number) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'ask_element', arguments: { project_id: 'shanti-a', element_id: 'COL-S0-C2', question: 'What size?' } } });

describe('MCP over HTTP at /mcp', () => {
  it('serves every tool to a real client, with typed results and structured errors', async () => {
    const app = await build();
    const run = await postCheck(app);
    const client = await connect(app);
    expect(client.getServerVersion()).toMatchObject({ name: BRAND.slug });
    expect(client.getInstructions()).toMatch(/list_projects/);
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(13);

    const project = await call(client, 'get_project', { project_id: 'shanti-a' });
    expect(project.data).toMatchObject({ project_id: 'shanti-a', name: 'Shanti Residency · Block A' });

    const status = await call(client, 'site_status', { session_id: SESSION, project_id: 'shanti-a' });
    expect(status.data.counts).toMatchObject({ elements_checked: 3, matching: 1, deviating: 1, unjudged: 1 });
    expect(status.data.deviations[0].sources[0]).toMatchObject({ type: 'site_photo', check_id: run.id, sha256: run.hashes.photo });

    const check = await call(client, 'get_check', { session_id: SESSION, check_id: run.id });
    expect(check.data.findings).toHaveLength(3);

    const missing = await call(client, 'get_project', { project_id: 'nope' });
    expect(missing.isError).toBe(true);
    expect(missing.data.error.code).toBe('not_found');
  });

  it('keeps nothing between requests, so any call can arrive on its own', async () => {
    const app = await build();
    // No initialize first: each POST is served by a fresh server.
    const res = await rpc(app, { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'list_projects', arguments: {} } });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.headers['mcp-session-id']).toBeUndefined();
    const body = res.json();
    expect(body).toMatchObject({ jsonrpc: '2.0', id: 7 });
    expect(body.result.structuredContent.projects[0].project_id).toBe('shanti-a');

    const [a, b] = await Promise.all([rpc(app, initialize), rpc(app, { jsonrpc: '2.0', id: 2, method: 'tools/list' })]);
    expect(a.json().result.serverInfo).toMatchObject({ name: BRAND.slug, version: '0.1.0' });
    expect(b.json().result.tools).toHaveLength(13);
    // A notification is taken with no answer to wait for.
    expect((await rpc(app, { jsonrpc: '2.0', method: 'notifications/initialized' })).statusCode).toBe(202);
  });

  it('does not hand out the ids of stored projects: list_projects over HTTP lists the built-in ones only', async () => {
    const app = await build();
    const made = await app.inject({ method: 'POST', url: '/api/projects', headers: { 'x-session': SESSION }, payload: { name: 'Test block', place: 'Indore', spec: DEMO_SPEC, anchors: [{ node: 'B2', face: 'south', height: 1.2 }] } });
    expect(made.statusCode).toBe(201);
    const id = made.json().id as string;
    const res = await rpc(app, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_projects', arguments: {} } });
    const listed = res.json().result.structuredContent;
    expect(listed).toMatchObject({ total: 2, returned: 2, capped: false });
    expect(listed.projects.map((p: { project_id: string }) => p.project_id)).toEqual(['shanti-a', 'plant-sample']);
    expect(listed.notice).toMatch(/^Only the built-in projects are listed here\./);
    expect(res.body).not.toContain(id);
    // Whoever was given the id still reads the project.
    const got = await rpc(app, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_project', arguments: { project_id: id } } });
    expect(got.json().result.structuredContent).toMatchObject({ project_id: id, name: 'Test block' });
  });

  it('sends the app’s security headers and never lets an answer be cached', async () => {
    const res = await rpc(await build(), initialize);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toMatch(/default-src 'self'/);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('takes POST only', async () => {
    const app = await build();
    for (const method of ['GET', 'DELETE', 'PUT'] as const) {
      const res = await app.inject({ method, url: '/mcp', headers: { accept: 'text/event-stream' } });
      expect(res.statusCode, method).toBe(405);
      expect(res.headers.allow).toBe('POST');
      expect(res.json()).toMatchObject({ jsonrpc: '2.0', error: { code: -32000 }, id: null });
    }
  });

  it('refuses what is not JSON-RPC without falling over', async () => {
    const app = await build();
    expect((await rpc(app, { hello: 'world' })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/mcp', payload: '{not json', headers: { accept: 'application/json, text/event-stream', 'content-type': 'application/json' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/mcp', payload: 'hello', headers: { accept: 'application/json, text/event-stream', 'content-type': 'text/plain' } })).statusCode).toBe(415);
    expect((await rpc(app, initialize, { accept: 'text/html' })).statusCode).toBe(406);
    const unknown = await rpc(app, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'delete_everything', arguments: {} } });
    expect(JSON.stringify(unknown.json())).toMatch(/delete_everything/);
    expect((await rpc(app, initialize)).statusCode).toBe(200);
  });

  it('refuses a browser page on another site, and takes a caller with no Origin or its own', async () => {
    const app = await build();
    const cross = await rpc(app, initialize, { origin: 'https://elsewhere.example', host: 'pramaan.example' });
    expect(cross.statusCode).toBe(403);
    expect(cross.json().error.message).toMatch(/another origin/);
    expect((await rpc(app, initialize, { origin: 'not a url', host: 'pramaan.example' })).statusCode).toBe(403);
    expect((await rpc(app, initialize, { origin: 'https://pramaan.example', host: 'pramaan.example' })).statusCode).toBe(200);
    expect((await rpc(app, initialize, { host: 'pramaan.example' })).statusCode).toBe(200);
  });

  it('limits how often one network may spend model quota, as the HTTP API does', async () => {
    // One check an hour per network means four drafts or questions an hour.
    const app = await build({ CHECKS_PER_IP_PER_HOUR: '1' });
    for (let i = 0; i < 4; i++) expect((await rpc(app, askCall(i))).json().result.isError, `call ${i}`).toBeUndefined();
    const fifth = (await rpc(app, askCall(5))).json().result;
    expect(fifth.isError).toBe(true);
    expect(fifth.structuredContent.error).toMatchObject({ code: 'too_many' });
    expect(fifth.structuredContent.error.retry_after_seconds).toBeGreaterThan(0);
    // Reading costs nothing and is not limited by this.
    const read = await rpc(app, { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'list_projects', arguments: {} } });
    expect(read.json().result.isError).toBeUndefined();
    // Another network has its own allowance.
    const elsewhere = await app.inject({ method: 'POST', url: '/mcp', payload: askCall(6), remoteAddress: '203.0.113.9', headers: { accept: 'application/json, text/event-stream', 'content-type': 'application/json' } });
    expect(elsewhere.json().result.isError).toBeUndefined();
  });

  it('takes a photograph of ordinary size, and answers a body that is too large in JSON-RPC', async () => {
    const app = await build();
    const headers = { accept: 'application/json, text/event-stream', 'content-type': 'application/json' };
    const big = { jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'read_drawing', arguments: { file_base64: Buffer.alloc(300 * 1024, 7).toString('base64') } } };
    const body = JSON.stringify(big);
    expect(body.length).toBeGreaterThan(400 * 1024);
    const answered = await app.inject({ method: 'POST', url: '/mcp', payload: body, headers });
    expect(answered.statusCode).toBe(200);
    expect(answered.json()).toMatchObject({ jsonrpc: '2.0', id: 11 });
    expect(answered.body).not.toMatch(/Request body is too large/);

    const huge = await app.inject({ method: 'POST', url: '/mcp', payload: Buffer.alloc(25 * 1024 * 1024, 0x20), headers });
    expect(huge.statusCode).toBe(413);
    expect(huge.json()).toEqual({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'The request is larger than 24 MB.' } });

    // Every other route keeps its 256 KB.
    const draft = await app.inject({ method: 'POST', url: '/api/issues/draft', payload: JSON.stringify({ pad: 'x'.repeat(300 * 1024) }), headers: { 'content-type': 'application/json' } });
    expect(draft.statusCode).toBe(413);
  });

  it('is not swallowed by the API’s 404 or by the web app’s fallback page', async () => {
    const webDir = await mkdtemp(path.join(os.tmpdir(), 'pramaan-web-'));
    closers.push(() => rm(webDir, { recursive: true, force: true }));
    await writeFile(path.join(webDir, 'index.html'), '<!doctype html><title>Pramaan</title>');
    const app = await build({ WEB_DIR: webDir });

    // The fallback page still answers deep links, and the API still answers its own 404.
    const deep = await app.inject({ url: '/checks/some-deep-link' });
    expect(deep.statusCode).toBe(200);
    expect(deep.headers['content-type']).toMatch(/text\/html/);
    const api = await app.inject({ url: '/api/nope' });
    expect(api.statusCode).toBe(404);
    expect(api.json().error).toBe('not_found');

    const listed = await rpc(app, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().result.tools).toHaveLength(13);
    const get = await app.inject({ url: '/mcp' });
    expect(get.statusCode).toBe(405);
    expect(get.headers['content-type']).toMatch(/application\/json/);
  });
});
