import { Writable } from 'node:stream';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { describe, expect, it, vi } from 'vitest';
import { createMcpServer } from '../../src/mcp/server.js';
import { HealthService } from '../../src/services/health.service.js';
import { createLogger } from '../../src/utils/logger.js';

function createSilentLogger() {
  return createLogger({
    level: 'silent',
    destination: new Writable({
      write(_chunk, _encoding, callback) {
        callback();
      },
    }),
  });
}

describe('health check MCP tools', () => {
  it('registers and invokes all 3 read-only health check tools', async () => {
    const logger = createSilentLogger();
    const healthService = new HealthService({
      services: [
        {
          name: 'public-api',
          url: 'https://api.example.com/health?token=NEVER_EXPOSE',
          headers: { Authorization: 'Bearer NEVER_EXPOSE_HEADER' },
        },
      ],
      lookupHost: vi.fn(async () => [
        { address: '93.184.216.34', family: 4 as const },
      ]),
      httpProbe: vi.fn(async () => ({ statusCode: 200, locationHeader: null })),
      logger,
    });

    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'stdio',
      enableMutations: false,
      githubConfigured: false,
      logger,
      healthService,
    });

    const client = new Client({ name: 'health-tools-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const { tools } = await client.listTools();
      for (const name of [
        'check_service_health',
        'list_monitored_services',
        'get_service_health_summary',
      ]) {
        const tool = tools.find((entry) => entry.name === name);
        expect(tool).toBeDefined();
        expect(tool?.annotations?.readOnlyHint).toBe(true);
        expect(tool?.annotations?.destructiveHint).toBe(false);
      }

      const listRes = await client.callTool({
        name: 'list_monitored_services',
        arguments: {},
      });
      expect(listRes.isError).toBeFalsy();
      expect(JSON.stringify(listRes.structuredContent)).not.toContain(
        'NEVER_EXPOSE',
      );

      const checkRes = await client.callTool({
        name: 'check_service_health',
        arguments: { service: 'public-api' },
      });
      expect(checkRes.isError).toBeFalsy();
      expect(checkRes.structuredContent).toMatchObject({
        available: true,
        state: 'healthy',
        statusCode: 200,
      });

      const summaryRes = await client.callTool({
        name: 'get_service_health_summary',
        arguments: { checkNow: false },
      });
      expect(summaryRes.isError).toBeFalsy();
      expect(summaryRes.structuredContent).toMatchObject({
        total: 1,
        healthy: 1,
        overallState: 'healthy',
      });
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });

  it('rejects arbitrary URLs and unknown services safely', async () => {
    const logger = createSilentLogger();
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'http',
      enableMutations: false,
      githubConfigured: false,
      logger,
      healthService: new HealthService({ logger }),
    });

    const client = new Client({ name: 'health-tools-err', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const arbitraryUrl = await client.callTool({
        name: 'check_service_health',
        arguments: { service: 'http://169.254.169.254/latest/meta-data' },
      });
      expect(arbitraryUrl.isError).toBe(true);

      const unknownService = await client.callTool({
        name: 'check_service_health',
        arguments: { service: 'does-not-exist' },
      });
      expect(unknownService.isError).toBe(true);
      expect(JSON.stringify(unknownService.content)).toContain('NOT_FOUND');
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });
});
