import type Dockerode from 'dockerode';
import { describe, expect, it, vi } from 'vitest';
import {
  buildDockerodeOptions,
  DockerService,
  parseDockerLogs,
  validateContainerId,
  type DockerClientAdapter,
} from '../../src/services/docker.service.js';
import { AppError } from '../../src/utils/errors.js';

function createMultiplexedFrame(
  streamType: 1 | 2,
  text: string,
): Buffer {
  const payload = Buffer.from(text, 'utf8');
  const header = Buffer.alloc(8);
  header[0] = streamType;
  header.writeUInt32BE(payload.length, 4);
  return Buffer.concat([header, payload]);
}

function createMockAdapter(
  overrides: Partial<DockerClientAdapter> = {},
): DockerClientAdapter {
  return {
    ping: vi.fn(async () => Buffer.from('OK')),
    listContainers: vi.fn(async () => [
      {
        Id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        Names: ['/web-api'],
        Image: 'node:24-alpine',
        State: 'running',
        Status: 'Up 2 hours',
        Created: 1_700_000_000,
        Ports: [{ PrivatePort: 3000, PublicPort: 8080, Type: 'tcp' }],
      } as Dockerode.ContainerInfo,
      {
        Id: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        Names: ['/worker-old'],
        Image: 'busybox:latest',
        State: 'exited',
        Status: 'Exited (0) 1 hour ago',
        Created: 1_699_999_000,
        Ports: [],
      } as Dockerode.ContainerInfo,
    ]),
    inspectContainer: vi.fn(
      async () =>
        ({
          Id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          Name: '/web-api',
          Image: 'sha256:imagehash',
          Created: '2026-01-01T00:00:00.000Z',
          Platform: 'linux',
          RestartCount: 2,
          Args: ['--secret=SHOULD_NOT_LEAK'],
          State: {
            Status: 'running',
            Running: true,
            Paused: false,
            Restarting: false,
            OOMKilled: false,
            ExitCode: 0,
            StartedAt: '2026-01-01T00:00:01.000Z',
            FinishedAt: '0001-01-01T00:00:00Z',
            Health: { Status: 'healthy' },
          },
          Config: {
            Hostname: 'web-api-host',
            User: 'node',
            Tty: false,
            Image: 'node:24-alpine',
            Env: ['API_KEY=TOP_SECRET_ENV_VALUE', 'NODE_ENV=production'],
            Cmd: ['node', 'server.js', '--token=CMD_SECRET'],
            Entrypoint: ['/entrypoint.sh'],
            Labels: {
              'app.name': 'web-api',
              'app.secret_key': 'LABEL_SECRET_VALUE',
              'auth.token': 'LABEL_TOKEN_VALUE',
            },
          },
          HostConfig: {
            NetworkMode: 'bridge',
            RestartPolicy: { Name: 'unless-stopped', MaximumRetryCount: 0 },
            Memory: 536_870_912,
            MemoryReservation: 134_217_728,
            CpuQuota: 100_000,
            CpuPeriod: 100_000,
            CpuShares: 1024,
            NanoCpus: 0,
            PidsLimit: 256,
          },
          NetworkSettings: {
            Ports: {
              '3000/tcp': [{ HostIp: '127.0.0.1', HostPort: '8080' }],
            },
            Networks: {
              bridge: {
                IPAddress: '172.17.0.2',
                Gateway: '172.17.0.1',
                Aliases: ['web-api'],
              },
            },
          },
          Mounts: [
            {
              Type: 'bind',
              Source: '/home/secret-user/.ssh/id_rsa',
              Destination: '/app/config',
              RW: false,
            },
          ],
        }) as unknown as Dockerode.ContainerInspectInfo,
    ),
    getContainerLogs: vi.fn(async () =>
      Buffer.concat([
        createMultiplexedFrame(
          1,
          '2026-01-01T00:00:01.000Z server started\n',
        ),
        createMultiplexedFrame(
          2,
          '2026-01-01T00:00:02.000Z warning: slow query\n',
        ),
      ]),
    ),
    getContainerStats: vi.fn(
      async () =>
        ({
          id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          read: '2026-01-01T00:00:05.000Z',
          cpu_stats: {
            cpu_usage: { total_usage: 200_000_000, percpu_usage: [1, 1] },
            system_cpu_usage: 2_000_000_000,
            online_cpus: 2,
          },
          precpu_stats: {
            cpu_usage: { total_usage: 100_000_000 },
            system_cpu_usage: 1_000_000_000,
          },
          memory_stats: {
            usage: 150_000_000,
            limit: 500_000_000,
            stats: { total_inactive_file: 50_000_000 },
          },
          networks: {
            eth0: { rx_bytes: 1200, tx_bytes: 800 },
            eth1: { rx_bytes: 300, tx_bytes: 200 },
          },
          blkio_stats: {
            io_service_bytes_recursive: [
              { op: 'Read', value: 4096 },
              { op: 'Write', value: 2048 },
            ],
          },
          pids_stats: {
            current: 12,
            limit: 256,
          },
        }) as unknown as Dockerode.ContainerStats,
    ),
    ...overrides,
  };
}

describe('buildDockerodeOptions', () => {
  it('uses platform-appropriate default socket/pipe paths', () => {
    expect(buildDockerodeOptions({ platform: 'win32' })).toMatchObject({
      socketPath: '//./pipe/docker_engine',
    });
    expect(buildDockerodeOptions({ platform: 'linux' })).toMatchObject({
      socketPath: '/var/run/docker.sock',
    });
  });

  it('supports explicit socketPath, unix://, npipe://, tcp://, and https:// hosts', () => {
    expect(
      buildDockerodeOptions({ socketPath: '/custom/docker.sock' }),
    ).toMatchObject({ socketPath: '/custom/docker.sock' });
    expect(
      buildDockerodeOptions({ dockerHost: 'unix:///var/run/alt.sock' }),
    ).toMatchObject({ socketPath: '/var/run/alt.sock' });
    expect(
      buildDockerodeOptions({ dockerHost: 'npipe:////./pipe/docker_engine' }),
    ).toMatchObject({ socketPath: '//./pipe/docker_engine' });
    expect(
      buildDockerodeOptions({ dockerHost: 'tcp://127.0.0.1:2375' }),
    ).toMatchObject({ protocol: 'http', host: '127.0.0.1', port: 2375 });
    expect(
      buildDockerodeOptions({ dockerHost: 'https://docker.local' }),
    ).toMatchObject({ protocol: 'https', host: 'docker.local', port: 2376 });
  });

  it('rejects embedded credentials in DOCKER_HOST', () => {
    expect(() =>
      buildDockerodeOptions({ dockerHost: 'https://user:pass@docker.local:2376' }),
    ).toThrowError(AppError);
  });
});

describe('validateContainerId', () => {
  it('accepts valid container IDs and names', () => {
    expect(validateContainerId('web-api_1.0')).toBe('web-api_1.0');
    expect(validateContainerId('a1b2c3d4e5f6')).toBe('a1b2c3d4e5f6');
  });

  it.each([
    '',
    '   ',
    '../etc/passwd',
    'web..api',
    '-leading-dash',
    'web;rm -rf /',
    'web api',
    'a'.repeat(129),
  ])('rejects invalid container identifier %s', (invalidId) => {
    expect(() => validateContainerId(invalidId)).toThrowError(AppError);
  });
});

describe('parseDockerLogs', () => {
  it('demultiplexes stdout/stderr frames and parses timestamps', () => {
    const buffer = Buffer.concat([
      createMultiplexedFrame(1, '2026-01-01T00:00:01.000Z hello stdout\n'),
      createMultiplexedFrame(2, '2026-01-01T00:00:02.000Z hello stderr\n'),
    ]);

    const parsed = parseDockerLogs(buffer, {
      tty: false,
      requestedStream: 'both',
      timestamps: true,
      maxBytes: 4096,
    });

    expect(parsed.truncated).toBe(false);
    expect(parsed.entries).toEqual([
      {
        stream: 'stdout',
        timestamp: '2026-01-01T00:00:01.000Z',
        message: 'hello stdout',
      },
      {
        stream: 'stderr',
        timestamp: '2026-01-01T00:00:02.000Z',
        message: 'hello stderr',
      },
    ]);
  });

  it('keeps the newest entries when truncating to maxBytes and supports TTY logs', () => {
    const buffer = Buffer.from('line-one\nline-two\nline-three\n', 'utf8');
    const parsed = parseDockerLogs(buffer, {
      tty: true,
      requestedStream: 'stdout',
      timestamps: false,
      maxBytes: 20,
    });

    expect(parsed.truncated).toBe(true);
    expect(parsed.bytesReturned).toBe(20);
    expect(parsed.entries.map((entry) => entry.message)).toEqual([
      'line-two',
      'line-three',
    ]);
  });
});

describe('DockerService', () => {
  it('lists, filters, and paginates containers', async () => {
    const service = new DockerService({ adapter: createMockAdapter() });

    const all = await service.listContainers({ limit: 1, offset: 0 });
    expect(all.pagination).toEqual({
      total: 2,
      limit: 1,
      offset: 0,
      returned: 1,
      hasMore: true,
    });
    expect(all.containers[0]).toMatchObject({
      name: 'web-api',
      shortId: 'aaaaaaaaaaaa',
      state: 'running',
      ports: [{ privatePort: 3000, publicPort: 8080, type: 'tcp' }],
    });

    const exited = await service.listContainers({ status: 'exited' });
    expect(exited.containers.map((c) => c.name)).toEqual(['worker-old']);

    const byName = await service.listContainers({ nameFilter: 'API' });
    expect(byName.containers.map((c) => c.name)).toEqual(['web-api']);
  });

  it('inspects container and strips env vars, cmd, entrypoint, args, mount sources, and sensitive labels', async () => {
    const service = new DockerService({ adapter: createMockAdapter() });
    const inspection = await service.inspectContainer('web-api');

    expect(inspection.config.envRedacted).toBe(true);
    expect(inspection.config.labels).toEqual({
      'app.name': 'web-api',
      'app.secret_key': '[REDACTED]',
      'auth.token': '[REDACTED]',
    });
    expect(inspection.mounts).toEqual([
      { type: 'bind', destination: '/app/config', readOnly: true },
    ]);
    expect(inspection.state.healthStatus).toBe('healthy');
    expect(inspection.state.finishedAt).toBeNull();

    const serialized = JSON.stringify(inspection);
    expect(serialized).not.toContain('TOP_SECRET_ENV_VALUE');
    expect(serialized).not.toContain('CMD_SECRET');
    expect(serialized).not.toContain('SHOULD_NOT_LEAK');
    expect(serialized).not.toContain('LABEL_SECRET_VALUE');
    expect(serialized).not.toContain('LABEL_TOKEN_VALUE');
    expect(serialized).not.toContain('id_rsa');
  });

  it('retrieves structured demuxed container logs', async () => {
    const service = new DockerService({ adapter: createMockAdapter() });
    const logs = await service.getContainerLogs('web-api', {
      tail: 50,
      timestamps: true,
    });

    expect(logs.lineCount).toBe(2);
    expect(logs.truncated).toBe(false);
    expect(logs.entries[0]?.stream).toBe('stdout');
    expect(logs.entries[1]?.stream).toBe('stderr');
  });

  it('normalizes container stats accurately and handles missing precpu stats', async () => {
    const service = new DockerService({ adapter: createMockAdapter() });
    const stats = await service.getContainerStats('web-api');

    expect(stats.cpu.usagePercent).toBe(20);
    expect(stats.memory).toEqual({
      usageBytes: 100_000_000,
      limitBytes: 500_000_000,
      cacheBytes: 50_000_000,
      usagePercent: 20,
    });
    expect(stats.network).toMatchObject({
      rxBytes: 1500,
      txBytes: 1000,
    });
    expect(stats.blockIo).toEqual({ readBytes: 4096, writeBytes: 2048 });
    expect(stats.pids).toEqual({ current: 12, limit: 256 });

    const missingCpuService = new DockerService({
      adapter: createMockAdapter({
        getContainerStats: vi.fn(
          async () =>
            ({
              id: 'missing',
              cpu_stats: {},
              precpu_stats: {},
              memory_stats: {},
            }) as unknown as Dockerode.ContainerStats,
        ),
      }),
    });
    const sparse = await missingCpuService.getContainerStats('web-api');
    expect(sparse.cpu.usagePercent).toBeNull();
    expect(sparse.memory.usagePercent).toBeNull();
    expect(sparse.network).toEqual({
      rxBytes: 0,
      txBytes: 0,
      interfaces: {},
    });
  });

  it('maps daemon unavailable, permission, 404, and timeout errors without leaking socket paths', async () => {
    const socketLeak = '//./pipe/secret_docker_engine';

    const unavailableService = new DockerService({
      adapter: createMockAdapter({
        listContainers: vi.fn(async () => {
          const err = new Error(`connect ENOENT ${socketLeak}`) as Error & {
            code: string;
          };
          err.code = 'ENOENT';
          throw err;
        }),
      }),
    });

    let caughtMessage = '';
    try {
      await unavailableService.listContainers();
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      const appErr = error as AppError;
      expect(appErr.code).toBe('DEPENDENCY_UNAVAILABLE');
      caughtMessage = appErr.toPublicMessage();
    }
    expect(caughtMessage).not.toContain(socketLeak);

    const notFoundService = new DockerService({
      adapter: createMockAdapter({
        inspectContainer: vi.fn(async () => {
          const err = new Error('no such container') as Error & {
            statusCode: number;
          };
          err.statusCode = 404;
          throw err;
        }),
      }),
    });
    await expect(
      notFoundService.inspectContainer('missing-app'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const deniedService = new DockerService({
      adapter: createMockAdapter({
        ping: vi.fn(async () => {
          const err = new Error(`permission denied ${socketLeak}`) as Error & {
            code: string;
          };
          err.code = 'EACCES';
          throw err;
        }),
      }),
    });
    await expect(deniedService.checkConnection()).rejects.toMatchObject({
      code: 'DEPENDENCY_UNAVAILABLE',
    });

    const timeoutService = new DockerService({
      adapter: createMockAdapter({
        listContainers: () => new Promise(() => undefined),
      }),
      timeoutMs: 25,
    });
    await expect(timeoutService.listContainers()).rejects.toThrowError(
      /Timed out/,
    );
  });
});
