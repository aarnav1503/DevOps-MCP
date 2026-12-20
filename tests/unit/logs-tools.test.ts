import { Writable } from 'node:stream';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { describe, expect, it } from 'vitest';
import { createMcpServer } from '../../src/mcp/server.js';
import {
  LogsService,
  parseRawLogLine,
  type LogSourceAdapter,
} from '../../src/services/logs.service.js';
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

const mockSource: LogSourceAdapter = {
  id: 'mock',
  type: 'custom',
  async read() {
    return {
      sourcesQueried: ['docker:api'],
      warnings: [],
      entries: [
        parseRawLogLine(
          '2026-03-01T10:00:00.000Z INFO request complete',
          { source: 'docker:api', sourceType: 'docker', stream: 'stdout' },
        )!,
        parseRawLogLine(
          '2026-03-01T10:01:00.000Z ERROR auth failed token=SECRET_LOG_TOKEN',
          { source: 'docker:api', sourceType: 'docker', stream: 'stderr' },
        )!,
        parseRawLogLine(
          '2026-03-01T10:01:10.000Z ERROR auth failed token=OTHER_SECRET_TOKEN',
          { source: 'docker:api', sourceType: 'docker', stream: 'stderr' },
        )!,
      ],
    };
  },
};

describe('log investigation MCP tools', () => {
  it('registers and executes search_logs, get_recent_errors, and get_log_summary', async () => {
    const logger = createSilentLogger();
    const logsService = new LogsService({
      extraSources: [mockSource],
      logger,
    });
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'stdio',
      enableMutations: false,
      githubConfigured: false,
      logger,
      logsService,
    });

    const client = new Client({ name: 'logs-tools-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const { tools } = await client.listTools();
      for (const name of [
        'search_logs',
        'get_recent_errors',
        'get_log_summary',
      ]) {
        const tool = tools.find((entry) => entry.name === name);
        expect(tool).toBeDefined();
        expect(tool?.annotations?.readOnlyHint).toBe(true);
        expect(tool?.annotations?.destructiveHint).toBe(false);
      }

      const search = await client.callTool({
        name: 'search_logs',
        arguments: { query: 'auth', severity: 'ERROR' },
      });
      expect(search.isError).toBeFalsy();
      expect(search.structuredContent).toMatchObject({
        pagination: { total: 2, returned: 2 },
      });
      expect(JSON.stringify(search.structuredContent)).not.toContain(
        'SECRET_LOG_TOKEN',
      );

      const recent = await client.callTool({
        name: 'get_recent_errors',
        arguments: {},
      });
      expect(recent.isError).toBeFalsy();
      expect(recent.structuredContent).toMatchObject({
        totalErrorCount: 2,
      });

      const summary = await client.callTool({
        name: 'get_log_summary',
        arguments: {},
      });
      expect(summary.isError).toBeFalsy();
      expect(summary.structuredContent).toMatchObject({
        totalEntries: 3,
        countsBySeverity: { DEBUG: 0, INFO: 1, WARN: 0, ERROR: 2, FATAL: 0 },
      });
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });

  it('rejects path-like source filters and invalid timestamps', async () => {
    const logger = createSilentLogger();
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'http',
      enableMutations: false,
      githubConfigured: false,
      logger,
      logsService: new LogsService({ extraSources: [mockSource], logger }),
    });

    const client = new Client({ name: 'logs-tools-err', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const pathTraversal = await client.callTool({
        name: 'search_logs',
        arguments: { source: '../../etc/passwd' },
      });
      expect(pathTraversal.isError).toBe(true);

      const badTime = await client.callTool({
        name: 'get_recent_errors',
        arguments: { since: 'yesterday-ish' },
      });
      expect(badTime.isError).toBe(true);

      const badSeverity = await client.callTool({
        name: 'search_logs',
        arguments: { severity: 'CRITICAL' },
      });
      expect(badSeverity.isError).toBe(true);
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });
});
