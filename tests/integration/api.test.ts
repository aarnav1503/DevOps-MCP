import { Writable } from 'node:stream';
import type Dockerode from 'dockerode';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiApp, startApiServer, type RunningApiServer } from '../../src/api/server.js';
import type { ApiDeps } from '../../src/api/http-helpers.js';
import { AuditService } from '../../src/security/audit.js';
import { PermissionService } from '../../src/security/permissions.js';
import {
  DockerService,
  type DockerClientAdapter,
} from '../../src/services/docker.service.js';
import {
  GitHubService,
  type GitHubClientAdapter,
} from '../../src/services/github.service.js';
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

function createMockDeps(overrides: Partial<ApiDeps> = {}): ApiDeps {
  const logger = createSilentLogger();

  const systemService = {
    getSystemMetrics: vi.fn(async () => ({
      partial: false,
      cpu: { usagePercent: 22.5, cores: { logical: 8, physical: 4 } },
      memory: { totalBytes: 16_000, usedBytes: 8_000, availableBytes: 8_000, usagePercent: 50 },
      disk: { filesystems: [], totals: { totalBytes: 100_000, usedBytes: 40_000, availableBytes: 60_000, usagePercent: 40 } },
      system: { os: { distro: 'Linux' }, hostname: 'host-1', platform: 'linux', architecture: 'x64', uptimeSeconds: 120 },
      errors: {},
      timestamp: '2026-03-01T00:00:00.000Z',
    })),
    getCpuInfo: vi.fn(async () => ({ usagePercent: 22.5 })),
    getMemoryInfo: vi.fn(async () => ({ usagePercent: 50 })),
    getDiskInfo: vi.fn(async () => ({ totals: { usagePercent: 40 } })),
    getSystemInfo: vi.fn(async () => ({ platform: 'linux', architecture: 'x64' })),
    listProcesses: vi.fn(async () => ({
      processes: [{ pid: 1, name: 'node' }],
      pagination: { total: 1, limit: 25, offset: 0, returned: 1, hasMore: false },
    })),
  } as unknown as SystemService;

  const dockerAdapter: DockerClientAdapter = {
    ping: vi.fn(async () => Buffer.from('OK')),
    listContainers: vi.fn(async () => [
      {
        Id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        Names: ['/api'],
        Image: 'node:24',
        State: 'running',
        Status: 'Up 1h',
        Created: 1_700_000_000,
        Ports: [],
      } as Dockerode.ContainerInfo,
      {
        Id: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        Names: ['/job'],
        Image: 'busybox',
        State: 'exited',
        Status: 'Exited (0)',
        Created: 1_699_999_000,
        Ports: [],
      } as Dockerode.ContainerInfo,
    ]),
    inspectContainer: vi.fn(
      async () =>
        ({
          Id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          Name: '/api',
          Image: 'node:24',
          Created: '2026-01-01T00:00:00Z',
          State: { Status: 'running', Running: true },
          Config: {
            Image: 'node:24',
            Env: ['API_SECRET=NEVER_RETURN_THIS'],
            Labels: {},
          },
          HostConfig: {},
          NetworkSettings: { Ports: {}, Networks: {} },
          Mounts: [],
        }) as unknown as Dockerode.ContainerInspectInfo,
    ),
    getContainerLogs: vi.fn(async () =>
      Buffer.from('2026-03-01T00:00:00.000Z started\n', 'utf8'),
    ),
    getContainerStats: vi.fn(
      async () =>
        ({
          id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          cpu_stats: { cpu_usage: { total_usage: 50 }, system_cpu_usage: 1000, online_cpus: 2 },
          precpu_stats: { cpu_usage: { total_usage: 0 }, system_cpu_usage: 0 },
          memory_stats: { usage: 1024, limit: 4096, stats: {} },
        }) as unknown as Dockerode.ContainerStats,
    ),
  };

  const dockerService = new DockerService({ adapter: dockerAdapter, logger });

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
                '2026-03-01T00:00:00.000Z ERROR auth failed token=SECRET_LOG_TOKEN',
                { source: 'docker:api', sourceType: 'docker', stream: 'stderr' },
              )!,
            ],
          };
        },
      },
    ],
    logger,
  });

  const healthService = new HealthService({
    services: [
      {
        name: 'web',
        url: 'https://web.example.com/health?key=SECRET_HEALTH_QS',
        headers: { Authorization: 'Bearer SECRET_HEALTH_HDR' },
      },
    ],
    lookupHost: vi.fn(async () => [
      { address: '93.184.216.34', family: 4 as const },
    ]),
    httpProbe: vi.fn(async () => ({ statusCode: 200, locationHeader: null })),
    logger,
  });

  const githubAdapter: GitHubClientAdapter = {
    listReposForAuthenticatedUser: vi.fn(async () => []),
    listReposForOwner: vi.fn(async () => [
      {
        name: 'app',
        full_name: 'octo/app',
        owner: { login: 'octo' },
        visibility: 'public',
        private: false,
        default_branch: 'main',
        html_url: 'https://github.com/octo/app',
      },
    ]),
    getRepository: vi.fn(async () => ({
      name: 'app',
      full_name: 'octo/app',
      owner: { login: 'octo' },
      visibility: 'public',
      private: false,
      default_branch: 'main',
      stargazers_count: 5,
      forks_count: 1,
      open_issues_count: 0,
      archived: false,
      html_url: 'https://github.com/octo/app',
    })),
    listCommits: vi.fn(async () => [
      {
        sha: 'abcdef1234567',
        html_url: 'https://github.com/octo/app/commit/abcdef1',
        author: { login: 'dev' },
        commit: { message: 'fix', author: { date: '2026-03-01T00:00:00Z' } },
      },
    ]),
    listPullRequests: vi.fn(async () => [
      {
        number: 1,
        title: 'PR 1',
        state: 'open',
        html_url: 'https://github.com/octo/app/pull/1',
        user: { login: 'dev' },
      },
    ]),
    listWorkflowRuns: vi.fn(async () => ({
      totalCount: 1,
      runs: [
        {
          id: 101,
          name: 'CI',
          status: 'completed',
          conclusion: 'success',
          html_url: 'https://github.com/octo/app/actions/runs/101',
        },
      ],
    })),
    getWorkflowRun: vi.fn(async () => ({
      id: 101,
      name: 'CI',
      status: 'completed',
      conclusion: 'success',
      html_url: 'https://github.com/octo/app/actions/runs/101',
    })),
    listWorkflowJobs: vi.fn(async () => [
      {
        id: 201,
        name: 'test',
        status: 'completed',
        conclusion: 'success',
        steps: [],
      },
    ]),
    downloadJobLogs: vi.fn(async () => 'ok password=SECRET_CI_PW\n'),
  };

  const githubService = new GitHubService({
    defaultOwner: 'octo',
    adapter: githubAdapter,
    logger,
  });

  const permissionService = new PermissionService();
  const auditService = new AuditService({ logger });

  return {
    systemService,
    dockerService,
    logsService,
    healthService,
    githubService,
    permissionService,
    auditService,
    logger,
    ...overrides,
  };
}

describe('REST API integration', () => {
  let running: RunningApiServer | undefined;

  afterEach(async () => {
    if (running !== undefined) {
      const target = running;
      running = undefined;
      await target.close();
    }
  });

  it('serves all v1 read-only endpoints with consistent envelopes and redacted outputs', async () => {
    const deps = createMockDeps();
    const app = await createApiApp({
      host: '127.0.0.1',
      port: 0,
      deps,
    });

    try {
      const routes = [
        '/health',
        '/api/v1/health',
        '/api/v1/system/metrics',
        '/api/v1/system/cpu',
        '/api/v1/system/memory',
        '/api/v1/system/disk',
        '/api/v1/system/info',
        '/api/v1/system/processes?limit=10',
        '/api/v1/docker/containers',
        '/api/v1/docker/containers/api',
        '/api/v1/docker/containers/api/logs?tail=10&timestamps=true',
        '/api/v1/docker/containers/api/stats',
        '/api/v1/logs/search?query=auth&severity=ERROR',
        '/api/v1/logs/errors',
        '/api/v1/logs/summary',
        '/api/v1/health/services',
        '/api/v1/health/services/web',
        '/api/v1/health/summary',
        '/api/v1/github/repositories',
        '/api/v1/github/repositories/octo/app',
        '/api/v1/github/repositories/octo/app/commits',
        '/api/v1/github/repositories/octo/app/pulls',
        '/api/v1/github/repositories/octo/app/workflows',
        '/api/v1/github/repositories/octo/app/workflows/101',
        '/api/v1/github/repositories/octo/app/workflows/101/logs?jobId=201',
        '/api/v1/audit/events',
        '/api/v1/audit/policy',
        '/api/v1/dashboard/overview',
      ];

      for (const url of routes) {
        const res = await app.inject({ method: 'GET', url });
        expect(res.statusCode, `Expected 200 for ${url}`).toBe(200);
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['x-request-id']).toBeTruthy();
        expect(res.body).not.toContain('NEVER_RETURN_THIS');
        expect(res.body).not.toContain('SECRET_LOG_TOKEN');
        expect(res.body).not.toContain('SECRET_HEALTH_QS');
        expect(res.body).not.toContain('SECRET_HEALTH_HDR');
        expect(res.body).not.toContain('SECRET_CI_PW');
      }

      const dashboard = (
        await app.inject({ method: 'GET', url: '/api/v1/dashboard/overview' })
      ).json() as {
        ok: boolean;
        data: {
          partial: boolean;
          overallStatus: string;
          docker: { counts: { total: number; running: number; exited: number } };
        };
      };
      expect(dashboard.ok).toBe(true);
      expect(dashboard.data.partial).toBe(false);
      expect(dashboard.data.docker.counts).toMatchObject({
        total: 2,
        running: 1,
        exited: 1,
      });

      expect(deps.auditService.getRecent({ limit: 50 }).length).toBeGreaterThan(
        10,
      );
    } finally {
      await app.close();
    }
  });

  it('handles partial service failures cleanly in dashboard overview', async () => {
    const deps = createMockDeps({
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
            message: 'GitHub not configured',
            expose: true,
          });
        }),
      } as unknown as GitHubService,
    });

    const app = await createApiApp({ host: '127.0.0.1', port: 0, deps });
    try {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/dashboard/overview',
      });
      expect(res.statusCode).toBe(200);
      const body = res.json() as {
        ok: boolean;
        data: {
          partial: boolean;
          overallStatus: string;
          docker: unknown;
          github: unknown;
          system: unknown;
          errors: Record<string, string>;
        };
      };
      expect(body.ok).toBe(true);
      expect(body.data.partial).toBe(true);
      expect(body.data.overallStatus).toBe('degraded');
      expect(body.data.docker).toBeNull();
      expect(body.data.github).toBeNull();
      expect(body.data.system).not.toBeNull();
      expect(body.data.errors['docker']).toBe('Docker down');
      expect(body.data.errors['github']).toBe('GitHub not configured');
    } finally {
      await app.close();
    }
  });

  it('enforces validation, auth, category permissions, CORS, rate limits, and 404 envelope', async () => {
    const apiKey = 'rest-api-secret-key';
    const deps = createMockDeps({
      permissionService: new PermissionService({
        allowedCategories: ['status', 'system'],
      }),
    });

    const app = await createApiApp({
      host: '127.0.0.1',
      port: 0,
      apiKey,
      corsOrigins: ['http://localhost:5173'],
      rateLimitPerMinute: 12,
      deps,
    });

    try {
      // Liveness stays unauthenticated
      expect(
        (await app.inject({ method: 'GET', url: '/api/v1/health' })).statusCode,
      ).toBe(200);

      // Missing & wrong API key -> 401
      expect(
        (await app.inject({ method: 'GET', url: '/api/v1/system/metrics' }))
          .statusCode,
      ).toBe(401);
      expect(
        (
          await app.inject({
            method: 'GET',
            url: '/api/v1/system/metrics',
            headers: { authorization: 'Bearer wrong' },
          })
        ).statusCode,
      ).toBe(401);

      // Allowed CORS origin & preflight
      const preflight = await app.inject({
        method: 'OPTIONS',
        url: '/api/v1/system/metrics',
        headers: { origin: 'http://localhost:5173' },
      });
      expect(preflight.statusCode).toBe(204);
      expect(preflight.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );

      // Disallowed CORS origin gets no ACAO header
      const badOrigin = await app.inject({
        method: 'GET',
        url: '/api/v1/system/metrics',
        headers: {
          authorization: `Bearer ${apiKey}`,
          origin: 'https://evil.example.com',
        },
      });
      expect(badOrigin.headers['access-control-allow-origin']).toBeUndefined();

      // Category permission denied -> 403
      const forbidden = await app.inject({
        method: 'GET',
        url: '/api/v1/docker/containers',
        headers: { authorization: `Bearer ${apiKey}` },
      });
      expect(forbidden.statusCode).toBe(403);

      // Validation error -> 400
      const badLimit = await app.inject({
        method: 'GET',
        url: '/api/v1/system/processes?limit=9999',
        headers: { authorization: `Bearer ${apiKey}` },
      });
      expect(badLimit.statusCode).toBe(400);

      // Unknown endpoint -> 404 envelope
      const missing = await app.inject({
        method: 'GET',
        url: '/api/v1/does-not-exist',
        headers: { authorization: `Bearer ${apiKey}` },
      });
      expect(missing.statusCode).toBe(404);
      expect((missing.json() as { ok: boolean }).ok).toBe(false);

      // Exhaust rate limit -> 429
      let hit429 = false;
      for (let i = 0; i < 15; i++) {
        const res = await app.inject({
          method: 'GET',
          url: '/api/v1/system/cpu',
          headers: { authorization: `Bearer ${apiKey}` },
        });
        if (res.statusCode === 429) {
          hit429 = true;
          expect(res.headers['retry-after']).toBeTruthy();
          break;
        }
      }
      expect(hit429).toBe(true);
    } finally {
      await app.close();
    }
  });

  it('starts on loopback and rejects unauthenticated non-loopback binding', async () => {
    const deps = createMockDeps();
    await expect(
      startApiServer({ host: '0.0.0.0', port: 0, deps }),
    ).rejects.toThrowError(/MCP_HTTP_API_KEY/);

    running = await startApiServer({ host: '127.0.0.1', port: 0, deps });
    const res = await fetch(`${running.url}/api/v1/health`);
    expect(res.status).toBe(200);
  });
});
