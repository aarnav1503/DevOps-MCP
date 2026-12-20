import { Writable } from 'node:stream';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { describe, expect, it, vi } from 'vitest';
import { createMcpServer } from '../../src/mcp/server.js';
import {
  SystemService,
  type SystemInfoProvider,
} from '../../src/services/system.service.js';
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

function createProvider(): SystemInfoProvider {
  return {
    cpu: vi.fn(async () => ({
      manufacturer: 'Intel',
      brand: 'Core i7-13700H',
      vendor: 'GenuineIntel',
      family: '6',
      model: '186',
      stepping: '2',
      revision: '',
      voltage: '',
      speed: 2.4,
      speedMin: 0.8,
      speedMax: 5.0,
      governor: '',
      cores: 20,
      physicalCores: 14,
      efficiencyCores: 8,
      performanceCores: 6,
      processors: 1,
      socket: 'BGA1744',
      flags: '',
      virtualization: true,
      cache: null,
    })),
    currentLoad: vi.fn(async () => ({
      avgLoad: 0.5,
      currentLoad: 18.2,
      currentLoadUser: 12,
      currentLoadSystem: 6.2,
      currentLoadNice: 0,
      currentLoadIdle: 81.8,
      currentLoadIowait: 0,
      currentLoadIrq: 0,
      currentLoadSteal: 0,
      currentLoadGuest: 0,
      currentLoadGuestNice: 0,
      rawCurrentLoad: 0,
      rawCurrentLoadUser: 0,
      rawCurrentLoadSystem: 0,
      rawCurrentLoadNice: 0,
      rawCurrentLoadIdle: 0,
      rawCurrentLoadIowait: 0,
      rawCurrentLoadIrq: 0,
      rawCurrentLoadSteal: 0,
      rawCurrentLoadGuest: 0,
      rawCurrentLoadGuestNice: 0,
      cpus: [],
    })),
    cpuCurrentSpeed: vi.fn(async () => ({
      min: 1.5,
      max: 4.5,
      avg: 3.1,
      cores: [3.1],
    })),
    mem: vi.fn(async () => ({
      total: 32_000_000_000,
      free: 16_000_000_000,
      used: 16_000_000_000,
      active: 14_000_000_000,
      available: 16_000_000_000,
      buffcache: 0,
      buffers: 0,
      cached: 0,
      slab: 0,
      reclaimable: 0,
      swaptotal: 0,
      swapused: 0,
      swapfree: 0,
      writeback: 0,
      dirty: 0,
      swapin_sec: null,
      swapout_sec: null,
      pagein_sec: null,
      pageout_sec: null,
    })),
    fsSize: vi.fn(async () => [
      {
        fs: 'C:',
        type: 'NTFS',
        size: 1_000_000_000_000,
        used: 400_000_000_000,
        available: 600_000_000_000,
        use: 40,
        mount: 'C:',
        rw: true,
      },
    ]),
    osInfo: vi.fn(async () => ({
      platform: 'win32',
      distro: 'Windows 11',
      release: '10.0.26100',
      codename: '',
      kernel: '10.0.26100',
      arch: 'x64',
      hostname: 'test-box',
      fqdn: 'test-box',
      codepage: '437',
      logofile: 'windows',
      serial: '',
      build: '26100',
      servicepack: '',
      uefi: true,
      installDate: null,
      lastUpdate: null,
    })),
    time: vi.fn(async () => ({
      current: 1_700_000_000_000,
      uptime: 7200,
      timezone: 'UTC',
      timezoneName: 'UTC',
    })),
    processes: vi.fn(async () => ({
      all: 2,
      running: 1,
      blocked: 0,
      sleeping: 1,
      unknown: 0,
      list: [
        {
          pid: 101,
          parentPid: 1,
          name: 'node',
          cpu: 9.5,
          cpuu: 7,
          cpus: 2.5,
          cpuTime: 10,
          mem: 1.2,
          priority: 0,
          memVsz: 1000,
          memRss: 2048,
          nice: 0,
          started: '',
          state: 'running',
          tty: '',
          user: 'me',
          command: 'node app.js',
          params: '',
          path: '',
        },
        {
          pid: 102,
          parentPid: 1,
          name: 'code',
          cpu: 4.1,
          cpuu: 3,
          cpus: 1.1,
          cpuTime: 5,
          mem: 2.5,
          priority: 0,
          memVsz: 2000,
          memRss: 4096,
          nice: 0,
          started: '',
          state: 'sleeping',
          tty: '',
          user: 'me',
          command: 'code',
          params: '',
          path: '',
        },
      ],
    })),
  };
}

describe('system MCP tools', () => {
  it('registers and executes all 6 read-only system monitoring tools', async () => {
    const logger = createSilentLogger();
    const systemService = new SystemService({
      provider: createProvider(),
      logger,
      cacheTtlMs: 0,
    });
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'stdio',
      enableMutations: false,
      githubConfigured: false,
      logger,
      systemService,
    });

    const client = new Client({ name: 'system-tools-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const { tools } = await client.listTools();
      const systemToolNames = [
        'get_system_metrics',
        'get_cpu_info',
        'get_memory_info',
        'get_disk_info',
        'get_system_info',
        'list_processes',
      ];

      for (const name of systemToolNames) {
        const tool = tools.find((entry) => entry.name === name);
        expect(tool).toBeDefined();
        expect(tool?.annotations?.readOnlyHint).toBe(true);
        expect(tool?.annotations?.destructiveHint).toBe(false);
      }

      const cpu = await client.callTool({ name: 'get_cpu_info', arguments: {} });
      expect(cpu.isError).toBeFalsy();
      expect(cpu.structuredContent).toMatchObject({
        manufacturer: 'Intel',
        usagePercent: 18.2,
      });

      const mem = await client.callTool({
        name: 'get_memory_info',
        arguments: {},
      });
      expect(mem.isError).toBeFalsy();
      expect(mem.structuredContent).toMatchObject({
        totalBytes: 32_000_000_000,
        usagePercent: 50,
      });

      const disk = await client.callTool({
        name: 'get_disk_info',
        arguments: {},
      });
      expect(disk.isError).toBeFalsy();
      expect(disk.structuredContent).toMatchObject({
        totals: { usagePercent: 40 },
      });

      const sys = await client.callTool({
        name: 'get_system_info',
        arguments: {},
      });
      expect(sys.isError).toBeFalsy();
      expect(sys.structuredContent).toMatchObject({
        hostname: 'test-box',
        uptimeSeconds: 7200,
      });

      const metrics = await client.callTool({
        name: 'get_system_metrics',
        arguments: {},
      });
      expect(metrics.isError).toBeFalsy();
      expect(metrics.structuredContent).toMatchObject({
        partial: false,
        errors: {},
      });

      const procs = await client.callTool({
        name: 'list_processes',
        arguments: { limit: 1, sortBy: 'memory', sortOrder: 'desc' },
      });
      expect(procs.isError).toBeFalsy();
      expect(procs.structuredContent).toMatchObject({
        pagination: { total: 2, limit: 1, offset: 0, returned: 1, hasMore: true },
        processes: [{ pid: 102, name: 'code' }],
      });
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });

  it('rejects invalid inputs and handles provider errors safely', async () => {
    const logger = createSilentLogger();
    const systemService = new SystemService({
      provider: {
        ...createProvider(),
        mem: vi.fn(async () => {
          throw new Error('secret internal failure');
        }),
      },
      logger,
      cacheTtlMs: 0,
    });
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'http',
      enableMutations: false,
      githubConfigured: false,
      logger,
      systemService,
    });

    const client = new Client({ name: 'system-tools-err', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const badLimit = await client.callTool({
        name: 'list_processes',
        arguments: { limit: 500 },
      });
      expect(badLimit.isError).toBe(true);

      const badSort = await client.callTool({
        name: 'list_processes',
        arguments: { sortBy: 'command' },
      });
      expect(badSort.isError).toBe(true);

      const extraArg = await client.callTool({
        name: 'get_cpu_info',
        arguments: { cmd: 'whoami' },
      });
      expect(extraArg.isError).toBe(true);

      const memError = await client.callTool({
        name: 'get_memory_info',
        arguments: {},
      });
      expect(memError.isError).toBe(true);
      expect(JSON.stringify(memError.content)).not.toContain(
        'secret internal failure',
      );
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });
});
