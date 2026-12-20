import { Writable } from 'node:stream';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import type Dockerode from 'dockerode';
import { describe, expect, it, vi } from 'vitest';
import { createMcpServer } from '../../src/mcp/server.js';
import {
  DockerService,
  type DockerClientAdapter,
} from '../../src/services/docker.service.js';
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

function createFrame(streamType: 1 | 2, text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  const header = Buffer.alloc(8);
  header[0] = streamType;
  header.writeUInt32BE(payload.length, 4);
  return Buffer.concat([header, payload]);
}

function createAdapter(): DockerClientAdapter {
  return {
    ping: vi.fn(async () => Buffer.from('OK')),
    listContainers: vi.fn(async () => [
      {
        Id: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
        Names: ['/api'],
        Image: 'node:24-alpine',
        State: 'running',
        Status: 'Up 10 minutes',
        Created: 1_700_000_000,
        Ports: [],
      } as Dockerode.ContainerInfo,
    ]),
    inspectContainer: vi.fn(
      async () =>
        ({
          Id: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
          Name: '/api',
          Image: 'node:24-alpine',
          Created: '2026-01-01T00:00:00.000Z',
          Platform: 'linux',
          RestartCount: 0,
          State: {
            Status: 'running',
            Running: true,
            Paused: false,
            Restarting: false,
            OOMKilled: false,
            ExitCode: 0,
            StartedAt: '2026-01-01T00:00:01.000Z',
            FinishedAt: '',
          },
          Config: {
            Hostname: 'api',
            User: 'node',
            Tty: false,
            Image: 'node:24-alpine',
            Env: ['SECRET_KEY=MUST_NOT_LEAK'],
            Labels: {},
          },
          HostConfig: {
            NetworkMode: 'bridge',
            RestartPolicy: { Name: 'no', MaximumRetryCount: 0 },
            Memory: 0,
            MemoryReservation: 0,
            CpuQuota: 0,
            CpuPeriod: 0,
            CpuShares: 0,
            NanoCpus: 0,
            PidsLimit: 0,
          },
          NetworkSettings: { Ports: {}, Networks: {} },
          Mounts: [],
        }) as unknown as Dockerode.ContainerInspectInfo,
    ),
    getContainerLogs: vi.fn(async () =>
      createFrame(1, '2026-01-01T00:00:01.000Z ready\n'),
    ),
    getContainerStats: vi.fn(
      async () =>
        ({
          id: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
          read: '2026-01-01T00:00:05.000Z',
          cpu_stats: {
            cpu_usage: { total_usage: 50 },
            system_cpu_usage: 1000,
            online_cpus: 2,
          },
          precpu_stats: {
            cpu_usage: { total_usage: 0 },
            system_cpu_usage: 0,
          },
          memory_stats: { usage: 1024, limit: 4096, stats: {} },
          networks: {},
          blkio_stats: { io_service_bytes_recursive: [] },
          pids_stats: { current: 5, limit: 100 },
        }) as unknown as Dockerode.ContainerStats,
    ),
  };
}

describe('Docker MCP tools', () => {
  it('registers and executes all 4 read-only Docker tools', async () => {
    const logger = createSilentLogger();
    const dockerService = new DockerService({
      adapter: createAdapter(),
      logger,
    });
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'stdio',
      enableMutations: false,
      githubConfigured: false,
      logger,
      dockerService,
    });

    const client = new Client({ name: 'docker-tools-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const { tools } = await client.listTools();
      const expectedDockerTools = [
        'list_containers',
        'inspect_container',
        'get_container_logs',
        'get_container_stats',
      ];
      for (const name of expectedDockerTools) {
        const tool = tools.find((entry) => entry.name === name);
        expect(tool).toBeDefined();
        expect(tool?.annotations?.readOnlyHint).toBe(true);
        expect(tool?.annotations?.destructiveHint).toBe(false);
      }

      const listRes = await client.callTool({
        name: 'list_containers',
        arguments: { status: 'running' },
      });
      expect(listRes.isError).toBeFalsy();
      expect(listRes.structuredContent).toMatchObject({
        pagination: { total: 1, returned: 1 },
      });

      const inspectRes = await client.callTool({
        name: 'inspect_container',
        arguments: { containerId: 'api' },
      });
      expect(inspectRes.isError).toBeFalsy();
      expect(JSON.stringify(inspectRes.structuredContent)).not.toContain(
        'MUST_NOT_LEAK',
      );

      const logsRes = await client.callTool({
        name: 'get_container_logs',
        arguments: { containerId: 'api', tail: 10 },
      });
      expect(logsRes.isError).toBeFalsy();
      expect(logsRes.structuredContent).toMatchObject({
        lineCount: 1,
        entries: [{ stream: 'stdout', message: 'ready' }],
      });

      const statsRes = await client.callTool({
        name: 'get_container_stats',
        arguments: { containerId: 'api' },
      });
      expect(statsRes.isError).toBeFalsy();
      expect(statsRes.structuredContent).toMatchObject({
        cpu: { usagePercent: 10 },
        memory: { usagePercent: 25 },
      });
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });

  it('rejects invalid parameters and reports unavailable Docker daemon safely', async () => {
    const logger = createSilentLogger();
    const dockerService = new DockerService({
      adapter: {
        ...createAdapter(),
        listContainers: vi.fn(async () => {
          const err = new Error(
            'connect ECONNREFUSED /secret/docker.sock',
          ) as Error & { code: string };
          err.code = 'ECONNREFUSED';
          throw err;
        }),
      },
      logger,
    });
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'http',
      enableMutations: false,
      githubConfigured: false,
      logger,
      dockerService,
    });

    const client = new Client({ name: 'docker-tools-err', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const badId = await client.callTool({
        name: 'inspect_container',
        arguments: { containerId: '../secret' },
      });
      expect(badId.isError).toBe(true);

      const badTail = await client.callTool({
        name: 'get_container_logs',
        arguments: { containerId: 'api', tail: 9999 },
      });
      expect(badTail.isError).toBe(true);

      const daemonDown = await client.callTool({
        name: 'list_containers',
        arguments: {},
      });
      expect(daemonDown.isError).toBe(true);
      const serialized = JSON.stringify(daemonDown.content);
      expect(serialized).toContain('DEPENDENCY_UNAVAILABLE');
      expect(serialized).not.toContain('/secret/docker.sock');
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });
});
