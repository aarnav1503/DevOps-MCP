import { Writable } from 'node:stream';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { afterEach, describe, expect, it } from 'vitest';
import { SERVER_METADATA } from '../../src/mcp/server.js';
import {
  startHttpServer,
  type RunningHttpServer,
} from '../../src/mcp/transports/http.js';
import { createLogger } from '../../src/utils/logger.js';

function createSilentLogger() {
  const sink = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  return createLogger({ level: 'silent', destination: sink });
}

describe('Streamable HTTP transport integration', () => {
  let running: RunningHttpServer | undefined;

  afterEach(async () => {
    if (running !== undefined) {
      const toClose = running;
      running = undefined;
      await toClose.close();
    }
  });

  it('serves MCP tools over Streamable HTTP and exposes /health', async () => {
    running = await startHttpServer({
      host: '127.0.0.1',
      port: 0,
      path: '/mcp',
      serverOptions: {
        nodeEnv: 'test',
        enableMutations: false,
        githubConfigured: false,
        logger: createSilentLogger(),
      },
      logger: createSilentLogger(),
    });

    const healthResponse = await fetch(
      `http://127.0.0.1:${running.port}/health`,
    );
    expect(healthResponse.status).toBe(200);
    expect(await healthResponse.json()).toEqual({
      status: 'ok',
      server: SERVER_METADATA.name,
      version: SERVER_METADATA.version,
      transport: 'streamable-http',
    });

    const client = new Client({
      name: 'http-integration-client',
      version: '1.0.0',
    });
    const transport = new StreamableHTTPClientTransport(new URL(running.url));

    await client.connect(transport);

    try {
      expect(client.getServerVersion()).toEqual(SERVER_METADATA);

      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name)).toEqual(
        expect.arrayContaining([
          'get_server_status',
          'get_system_metrics',
          'get_cpu_info',
          'get_memory_info',
          'get_disk_info',
          'get_system_info',
          'list_processes',
          'list_containers',
          'inspect_container',
          'get_container_logs',
          'get_container_stats',
          'search_logs',
          'get_recent_errors',
          'get_log_summary',
          'check_service_health',
          'list_monitored_services',
          'get_service_health_summary',
          'list_repositories',
          'get_repository_details',
          'list_commits',
          'list_pull_requests',
          'get_workflow_runs',
          'get_workflow_details',
          'get_workflow_logs',
        ]),
      );

      const memResult = await client.callTool({
        name: 'get_memory_info',
        arguments: {},
      });
      expect(memResult.isError).toBeFalsy();
      expect(memResult.structuredContent).toMatchObject({
        totalBytes: expect.any(Number),
      });

      const { resources } = await client.listResources();
      expect(resources).toHaveLength(7);

      const { prompts } = await client.listPrompts();
      expect(prompts).toHaveLength(6);

      const result = await client.callTool({
        name: 'get_server_status',
        arguments: { includeCapabilities: true },
      });
      expect(result.isError).toBeFalsy();
      expect(result.structuredContent).toMatchObject({
        status: 'ok',
        server: SERVER_METADATA,
        environment: 'test',
        transport: 'http',
        mutationsEnabled: false,
        githubConfigured: false,
        capabilities: { tools: true },
      });

      const invalidResult = await client.callTool({
        name: 'get_server_status',
        arguments: { includeCapabilities: 123 },
      });
      expect(invalidResult.isError).toBe(true);
    } finally {
      await client.close();
    }
  });

  it('enforces localhost Host and Origin header validation by default', async () => {
    running = await startHttpServer({
      host: '127.0.0.1',
      port: 0,
      path: '/mcp',
      serverOptions: {
        nodeEnv: 'test',
        enableMutations: false,
        githubConfigured: false,
        logger: createSilentLogger(),
      },
      logger: createSilentLogger(),
    });

    const badHostResponse = await running.app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        host: 'evil.example.com',
        'content-type': 'application/json',
      },
      payload: {},
    });
    expect(badHostResponse.statusCode).toBe(403);

    const badOriginResponse = await running.app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        host: `127.0.0.1:${running.port}`,
        origin: 'https://evil.example.com',
        'content-type': 'application/json',
      },
      payload: {},
    });
    expect(badOriginResponse.statusCode).toBe(403);
  });

  it('supports idempotent graceful shutdown', async () => {
    running = await startHttpServer({
      host: '127.0.0.1',
      port: 0,
      path: '/mcp',
      serverOptions: {
        nodeEnv: 'test',
        enableMutations: false,
        githubConfigured: false,
        logger: createSilentLogger(),
      },
      logger: createSilentLogger(),
    });

    const targetUrl = running.url;
    await Promise.all([running.close(), running.close()]);
    running = undefined;

    await expect(fetch(targetUrl, { method: 'POST' })).rejects.toThrow();
  });
});
