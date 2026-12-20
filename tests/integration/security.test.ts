import { Writable } from 'node:stream';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createMcpServer } from '../../src/mcp/server.js';
import {
  startHttpServer,
  type RunningHttpServer,
} from '../../src/mcp/transports/http.js';
import { AuditService } from '../../src/security/audit.js';
import { PermissionService } from '../../src/security/permissions.js';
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

describe('MCP security interceptor & audit integration', () => {
  let running: RunningHttpServer | undefined;

  afterEach(async () => {
    if (running !== undefined) {
      const target = running;
      running = undefined;
      await target.close();
    }
  });

  it('enforces tool denials and records success, denied, and error audit events', async () => {
    const logger = createSilentLogger();
    const auditService = new AuditService({ logger });
    const permissionService = new PermissionService({
      deniedTools: ['get_server_status'],
    });
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'stdio',
      enableMutations: false,
      githubConfigured: false,
      logger,
      permissionService,
      auditService,
      healthService: new HealthService({ logger }),
    });

    const client = new Client({ name: 'security-int-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const denied = await client.callTool({
        name: 'get_server_status',
        arguments: {},
      });
      expect(denied.isError).toBe(true);
      expect(JSON.stringify(denied.content)).toContain('PERMISSION_DENIED');

      const allowed = await client.callTool({
        name: 'list_monitored_services',
        arguments: {},
      });
      expect(allowed.isError).toBeFalsy();

      const failed = await client.callTool({
        name: 'check_service_health',
        arguments: { service: 'missing-svc' },
      });
      expect(failed.isError).toBe(true);

      const records = auditService.getRecent({ limit: 10 });
      expect(records).toHaveLength(3);
      expect(records.map((r) => r.outcome)).toEqual([
        'error',
        'success',
        'denied',
      ]);
      expect(records[0]?.errorCode).toBe('NOT_FOUND');
      expect(records[0]?.target).toBe('missing-svc');
      expect(records[2]?.errorCode).toBe('PERMISSION_DENIED');
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });

  it('enforces Bearer API key, security headers, rate limits, and blocks unauthenticated non-loopback bind', async () => {
    const logger = createSilentLogger();

    await expect(
      startHttpServer({
        host: '0.0.0.0',
        port: 0,
        path: '/mcp',
        serverOptions: {
          nodeEnv: 'test',
          enableMutations: false,
          githubConfigured: false,
          logger,
        },
        logger,
      }),
    ).rejects.toThrowError(/MCP_HTTP_API_KEY/);

    const apiKey = 'test-bearer-api-key-12345';
    const auditService = new AuditService({ logger });
    running = await startHttpServer({
      host: '127.0.0.1',
      port: 0,
      path: '/mcp',
      apiKey,
      rateLimitPerMinute: 10,
      serverOptions: {
        nodeEnv: 'test',
        enableMutations: false,
        githubConfigured: false,
        logger,
        auditService,
      },
      logger,
    });

    const healthRes = await fetch(`http://127.0.0.1:${running.port}/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(healthRes.headers.get('x-frame-options')).toBe('DENY');
    expect(healthRes.headers.get('x-request-id')).toBeTruthy();

    const noAuth = await fetch(running.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(noAuth.status).toBe(401);

    const badAuth = await fetch(running.url, {
      method: 'POST',
      headers: {
        authorization: 'Bearer wrong-key',
        'content-type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    expect(badAuth.status).toBe(401);

    const client = new Client({ name: 'http-auth-client', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(running.url), {
      requestInit: {
        headers: {
          authorization: `Bearer ${apiKey}`,
        },
      },
    });
    await client.connect(transport);
    try {
      const status = await client.callTool({
        name: 'get_server_status',
        arguments: {},
      });
      expect(status.isError).toBeFalsy();
      expect(auditService.getRecent({ tool: 'get_server_status' })).toHaveLength(1);
    } finally {
      await client.close();
    }

    // Exhaust rate limit (10 requests/min).
    let saw429 = false;
    for (let i = 0; i < 12; i++) {
      const res = await fetch(running.url, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      if (res.status === 429) {
        saw429 = true;
        expect(res.headers.get('retry-after')).toBeTruthy();
        break;
      }
    }
    expect(saw429).toBe(true);
  });
});
