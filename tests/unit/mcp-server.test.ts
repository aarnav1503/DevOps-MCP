import { Writable } from 'node:stream';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { describe, expect, it } from 'vitest';
import { createMcpServer, SERVER_METADATA } from '../../src/mcp/server.js';
import { AppError, formatToolError } from '../../src/utils/errors.js';
import { createLogger } from '../../src/utils/logger.js';

function createSilentLogger() {
  const sink = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  return createLogger({ level: 'silent', destination: sink });
}

describe('createMcpServer', () => {
  it('registers metadata, capabilities, and read-only get_server_status tool', async () => {
    const logger = createSilentLogger();
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'stdio',
      enableMutations: false,
      githubConfigured: false,
      logger,
      startedAtMs: Date.now() - 5_000,
    });

    const client = new Client({ name: 'unit-test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      expect(client.getServerVersion()).toEqual(SERVER_METADATA);
      expect(client.getServerCapabilities()?.tools).toBeDefined();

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
      const statusTool = tools.find((tool) => tool.name === 'get_server_status');
      expect(statusTool?.annotations?.readOnlyHint).toBe(true);
      expect(statusTool?.annotations?.destructiveHint).toBe(false);

      const defaultResult = await client.callTool({
        name: 'get_server_status',
        arguments: {},
      });
      expect(defaultResult.isError).toBeFalsy();
      expect(defaultResult.structuredContent).toMatchObject({
        status: 'ok',
        server: SERVER_METADATA,
        environment: 'test',
        transport: 'stdio',
        mutationsEnabled: false,
        githubConfigured: false,
      });
      expect(
        (defaultResult.structuredContent as Record<string, unknown>)[
          'capabilities'
        ],
      ).toBeUndefined();

      const withCapsResult = await client.callTool({
        name: 'get_server_status',
        arguments: { includeCapabilities: true },
      });
      expect(withCapsResult.structuredContent).toMatchObject({
        capabilities: { tools: true },
      });
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });

  it('rejects invalid input arguments safely', async () => {
    const logger = createSilentLogger();
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'http',
      enableMutations: false,
      githubConfigured: true,
      logger,
    });

    const client = new Client({ name: 'unit-test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const result = await client.callTool({
        name: 'get_server_status',
        arguments: { includeCapabilities: 'not-a-boolean' },
      });
      expect(result.isError).toBe(true);
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });
});

describe('formatToolError', () => {
  it('exposes explicit AppError messages when expose=true', () => {
    const result = formatToolError(
      new AppError({
        code: 'INVALID_INPUT',
        message: 'Field "name" is required',
        expose: true,
      }),
      createSilentLogger(),
      'test_tool',
    );

    expect(result.isError).toBe(true);
    expect(result.content[0]).toEqual({
      type: 'text',
      text: JSON.stringify({
        error: {
          code: 'INVALID_INPUT',
          message: 'Field "name" is required',
        },
      }),
    });
  });

  it('hides internal details for non-exposed errors', () => {
    const result = formatToolError(
      new Error('sensitive db password leaked here'),
      createSilentLogger(),
      'test_tool',
    );

    expect(result.isError).toBe(true);
    const serialized = JSON.stringify(result.content);
    expect(serialized).not.toContain('sensitive db password');
    expect(serialized).toContain('INTERNAL_ERROR');
  });
});
