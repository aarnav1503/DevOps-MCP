import { Writable } from 'node:stream';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { describe, expect, it, vi } from 'vitest';
import { createMcpServer } from '../../src/mcp/server.js';
import { AuditService } from '../../src/security/audit.js';
import { PermissionService } from '../../src/security/permissions.js';
import type { DockerService } from '../../src/services/docker.service.js';
import type { GitHubService } from '../../src/services/github.service.js';
import { HealthService } from '../../src/services/health.service.js';
import {
  LogsService,
  parseRawLogLine,
} from '../../src/services/logs.service.js';
import type { SystemService } from '../../src/services/system.service.js';
import { AppError } from '../../src/utils/errors.js';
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

function createMockServices(logger: ReturnType<typeof createSilentLogger>) {
  const systemService = {
    getSystemMetrics: vi.fn(async () => ({
      partial: false,
      cpu: { usagePercent: 25 },
      memory: { usagePercent: 40 },
      disk: { totals: { usagePercent: 30 } },
      system: { platform: 'linux', architecture: 'x64' },
      errors: {},
      timestamp: '2026-03-01T00:00:00.000Z',
    })),
  } as unknown as SystemService;

  const dockerService = {
    listContainers: vi.fn(async () => ({
      containers: [{ id: 'abc', name: 'api', state: 'running' }],
      pagination: { total: 1, limit: 25, offset: 0, returned: 1, hasMore: false },
      timestamp: '2026-03-01T00:00:00.000Z',
    })),
  } as unknown as DockerService;

  const healthService = new HealthService({
    services: [
      {
        name: 'api',
        url: 'https://api.example.com/health?token=SECRET_HEALTH_QS',
        headers: { Authorization: 'Bearer SECRET_HEALTH_HDR' },
      },
    ],
    logger,
  });

  const logsService = new LogsService({
    extraSources: [
      {
        id: 'mock',
        type: 'custom',
        async read() {
          return {
            sourcesQueried: ['docker:api'],
            warnings: [],
            entries: [
              parseRawLogLine(
                '2026-03-01T00:00:00.000Z ERROR auth token=SECRET_LOG_TOK',
                { source: 'docker:api', sourceType: 'docker', stream: 'stderr' },
              )!,
            ],
          };
        },
      },
    ],
    logger,
  });

  const githubService = {
    listRepositories: vi.fn(async () => ({
      owner: 'octo',
      repositories: [
        {
          name: 'app',
          fullName: 'octo/app',
          owner: 'octo',
          visibility: 'public',
          private: false,
          defaultBranch: 'main',
          description: 'App',
          language: 'TypeScript',
          url: 'https://github.com/octo/app',
          updatedAt: '2026-03-01T00:00:00Z',
        },
      ],
      pagination: { page: 1, perPage: 20, returned: 1, hasMore: false },
      timestamp: '2026-03-01T00:00:00Z',
    })),
    getWorkflowRuns: vi.fn(async () => ({
      repository: 'octo/app',
      totalCount: 1,
      runs: [
        {
          id: 99,
          name: 'CI',
          status: 'completed',
          conclusion: 'failure',
          headBranch: 'main',
          headSha: 'abc',
          event: 'push',
          runNumber: 1,
          attempt: 1,
          url: 'https://github.com/octo/app/actions/runs/99',
          createdAt: '2026-03-01T00:00:00Z',
          updatedAt: '2026-03-01T00:01:00Z',
        },
      ],
      pagination: { page: 1, perPage: 5, returned: 1, hasMore: false },
      timestamp: '2026-03-01T00:00:00Z',
    })),
  } as unknown as GitHubService;

  return {
    systemService,
    dockerService,
    healthService,
    logsService,
    githubService,
  };
}

describe('MCP resources & prompts', () => {
  it('advertises capabilities, exposes all 7 resources, 6 prompts, and preserves all 24 tools', async () => {
    const logger = createSilentLogger();
    const auditService = new AuditService({ logger });
    const services = createMockServices(logger);
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'stdio',
      enableMutations: false,
      githubConfigured: false,
      logger,
      auditService,
      ...services,
    });

    const client = new Client({ name: 'res-prompt-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const caps = client.getServerCapabilities();
      expect(caps?.tools).toBeDefined();
      expect(caps?.resources).toBeDefined();
      expect(caps?.prompts).toBeDefined();

      expect((await client.listTools()).tools).toHaveLength(24);

      const { resources } = await client.listResources();
      const uris = resources.map((r) => r.uri);
      expect(uris).toEqual(
        expect.arrayContaining([
          'system://overview',
          'docker://containers',
          'health://services',
          'logs://recent-errors',
          'github://repositories',
          'github://workflows',
          'audit://recent',
        ]),
      );

      for (const uri of uris) {
        const res = await client.readResource({ uri });
        const text =
          res.contents[0] && 'text' in res.contents[0]
            ? res.contents[0].text
            : '';
        const parsed = JSON.parse(text) as Record<string, unknown>;
        expect(parsed['available']).toBe(true);
        expect(text).not.toContain('SECRET_HEALTH_QS');
        expect(text).not.toContain('SECRET_HEALTH_HDR');
        expect(text).not.toContain('SECRET_LOG_TOK');
      }

      const { prompts } = await client.listPrompts();
      expect(prompts.map((p) => p.name)).toEqual(
        expect.arrayContaining([
          'investigate_incident',
          'analyze_system_health',
          'debug_container',
          'analyze_ci_failure',
          'summarize_logs',
          'generate_incident_report',
        ]),
      );

      const promptChecks: Array<{
        name: string;
        args: Record<string, string>;
      }> = [
        {
          name: 'investigate_incident',
          args: { symptom: '502 errors', service: 'api', timeRange: 'last 15m' },
        },
        {
          name: 'analyze_system_health',
          args: { focusArea: 'memory' },
        },
        {
          name: 'debug_container',
          args: { containerId: 'api', symptom: 'restart loop', logTail: '50' },
        },
        {
          name: 'analyze_ci_failure',
          args: { owner: 'octo', repo: 'app', runId: '99' },
        },
        {
          name: 'summarize_logs',
          args: { source: 'docker:api', severity: 'ERROR' },
        },
        {
          name: 'generate_incident_report',
          args: { incidentTitle: 'API Outage', severity: 'SEV2' },
        },
      ];

      for (const check of promptChecks) {
        const promptRes = await client.getPrompt({
          name: check.name,
          arguments: check.args,
        });
        const first = promptRes.messages[0];
        const text =
          first?.content.type === 'text' ? first.content.text : '';
        expect(text).toContain('Confirmed Facts');
        expect(text).toContain('Hypotheses');
      }

      const auditRecords = auditService.getRecent({ limit: 50 });
      expect(auditRecords.some((r) => r.tool === 'resource:system-overview')).toBe(
        true,
      );
      expect(
        auditRecords.some((r) => r.tool === 'prompt:investigate_incident'),
      ).toBe(true);
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });

  it('handles unavailable services, truncates oversized resources, validates prompt args, and enforces category permissions', async () => {
    const logger = createSilentLogger();
    const auditService = new AuditService({ logger });
    const permissionService = new PermissionService({
      allowedCategories: ['status', 'system', 'logs'],
    });
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'http',
      enableMutations: false,
      githubConfigured: false,
      logger,
      permissionService,
      auditService,
      systemService: {
        getSystemMetrics: vi.fn(async () => ({
          huge: 'A'.repeat(40_000),
        })),
      } as unknown as SystemService,
      dockerService: {
        listContainers: vi.fn(async () => {
          throw new AppError({
            code: 'DEPENDENCY_UNAVAILABLE',
            message: 'Docker down',
            expose: true,
          });
        }),
      } as unknown as DockerService,
      githubService: {
        listRepositories: vi.fn(async () => {
          throw new AppError({
            code: 'CONFIG_ERROR',
            message: 'GITHUB_TOKEN missing',
            expose: true,
          });
        }),
      } as unknown as GitHubService,
    });

    const client = new Client({ name: 'res-err-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const truncatedRes = await client.readResource({
        uri: 'system://overview',
      });
      const truncatedText =
        truncatedRes.contents[0] && 'text' in truncatedRes.contents[0]
          ? truncatedRes.contents[0].text
          : '';
      expect(JSON.parse(truncatedText)).toMatchObject({ truncated: true });

      // Permission denied for docker category on both resource and prompt
      await expect(
        client.readResource({ uri: 'docker://containers' }),
      ).rejects.toThrow();
      await expect(
        client.getPrompt({
          name: 'debug_container',
          arguments: { containerId: 'api' },
        }),
      ).rejects.toThrow();

      // Invalid prompt args rejected
      await expect(
        client.getPrompt({
          name: 'summarize_logs',
          arguments: { source: '../../etc/passwd' },
        }),
      ).rejects.toThrow();

      const deniedEvents = auditService.getRecent({ outcome: 'denied' });
      expect(deniedEvents.length).toBeGreaterThanOrEqual(2);
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });

  it('returns available: false gracefully when backing services are unavailable', async () => {
    const logger = createSilentLogger();
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'stdio',
      enableMutations: false,
      githubConfigured: false,
      logger,
      dockerService: {
        listContainers: vi.fn(async () => {
          throw new AppError({
            code: 'DEPENDENCY_UNAVAILABLE',
            message: 'Docker Engine is unavailable or unreachable.',
            expose: true,
          });
        }),
      } as unknown as DockerService,
      githubService: {
        listRepositories: vi.fn(async () => {
          throw new AppError({
            code: 'CONFIG_ERROR',
            message: 'GITHUB_TOKEN is required for this operation.',
            expose: true,
          });
        }),
      } as unknown as GitHubService,
    });

    const client = new Client({ name: 'res-unavail-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const dockerRes = await client.readResource({
        uri: 'docker://containers',
      });
      const dockerText =
        dockerRes.contents[0] && 'text' in dockerRes.contents[0]
          ? dockerRes.contents[0].text
          : '';
      expect(JSON.parse(dockerText)).toMatchObject({ available: false });

      const ghRes = await client.readResource({
        uri: 'github://repositories',
      });
      const ghText =
        ghRes.contents[0] && 'text' in ghRes.contents[0]
          ? ghRes.contents[0].text
          : '';
      expect(JSON.parse(ghText)).toMatchObject({ available: false });
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });
});
