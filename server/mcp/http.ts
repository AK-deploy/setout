import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { HourlyLimiter } from '../limits.js';
import { type McpDeps, buildMcpServer } from './tools.js';

export const MCP_PATH = '/mcp';

/** A 16 MB photo is about 22 MB as base64, so the tool route takes more than the 256 KB of every other route. */
const MCP_BODY_LIMIT = 24 * 1024 * 1024;

function rpcError(reply: FastifyReply, status: number, message: string) {
  return reply.status(status).send({ jsonrpc: '2.0', error: { code: -32000, message }, id: null });
}

/** A body over the limit gets a JSON-RPC answer; any other error goes to the app's own handler. */
function tooLargeAsRpc(error: FastifyError, _req: FastifyRequest, reply: FastifyReply) {
  if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
    return reply.status(413).send({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'The request is larger than 24 MB.' } });
  }
  return reply.send(error);
}

/**
 * The tools over Streamable HTTP at `/mcp`, as a Fastify plugin. Stateless: each POST gets its own
 * server and transport and a plain JSON answer, so any instance can take any request and nothing
 * is held between calls. A caller is known only by the session id it passes to a tool.
 */
export async function mcpHttp(app: FastifyInstance, deps: McpDeps): Promise<void> {
  // The same allowance per network that the HTTP API gives its own drafts and questions.
  const textLimiter = new HourlyLimiter(deps.config.checksPerIpPerHour * 4);

  app.post(MCP_PATH, { bodyLimit: MCP_BODY_LIMIT, errorHandler: tooLargeAsRpc }, async (req: FastifyRequest, reply: FastifyReply) => {
    // A browser page on another site has no business here. Clients that are not browsers send no Origin.
    const origin = req.headers.origin;
    if (origin !== undefined && !sameHost(origin, req.host)) return rpcError(reply, 403, 'Requests from another origin are not allowed.');

    const server = buildMcpServer({
      ...deps,
      throttle: () => textLimiter.take(req.ip),
      log: (message, err) => req.log.error({ err }, message),
    });
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    try {
      await server.connect(transport);
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) {
        if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
      }
      // Fastify has already read and parsed the body, so it is handed over as it is.
      const answer = await transport.handleRequest(new Request(`${req.protocol}://${req.host}${req.url}`, { method: 'POST', headers }), { parsedBody: req.body });
      answer.headers.forEach((value, name) => void reply.header(name, value));
      return await reply.status(answer.status).header('Cache-Control', 'no-store').send(Buffer.from(await answer.arrayBuffer()));
    } finally {
      await transport.close().catch(() => undefined);
      await server.close().catch(() => undefined);
    }
  });

  // Nothing is streamed and no session is kept, so there is nothing to GET or DELETE.
  app.route({
    method: ['GET', 'DELETE', 'PUT', 'PATCH'],
    url: MCP_PATH,
    handler: (_req, reply) => rpcError(reply.header('Allow', 'POST'), 405, 'Method not allowed. Send JSON-RPC to this address with POST.'),
  });
}

function sameHost(origin: string, host: string): boolean {
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
