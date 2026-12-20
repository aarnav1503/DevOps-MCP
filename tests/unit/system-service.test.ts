import { describe, expect, it, vi } from 'vitest';
import {
  SystemService,
  type SystemInfoProvider,
} from '../../src/services/system.service.js';
import { AppError } from '../../src/utils/errors.js';

function createMockProvider(
  overrides: Partial<SystemInfoProvider> = {},
): SystemInfoProvider {
  return {
    cpu: vi.fn(async () => ({
      manufacturer: 'AMD',
      brand: 'Ryzen 7 5800H',
      vendor: 'AuthenticAMD',
      family: '25',
      model: '80',
      stepping: '0',
      revision: '',
      voltage: '',
      speed: 3.2,
      speedMin: 1.2,
      speedMax: 4.4,
      governor: '',
      cores: 16,
      physicalCores: 8,
      efficiencyCores: 0,
      performanceCores: 0,
      processors: 1,
      socket: 'FP6',
      flags: '',
      virtualization: true,
      cache: null,
    })),
    currentLoad: vi.fn(async () => ({
      avgLoad: 0.8,
      currentLoad: 34.567,
      currentLoadUser: 24,
      currentLoadSystem: 10.567,
      currentLoadNice: 0,
      currentLoadIdle: 65.433,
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
      min: 2.0,
      max: 4.2,
      avg: 3.65,
      cores: [3.6, 3.7],
    })),
    mem: vi.fn(async () => ({
      total: 16_000_000_000,
      free: 4_000_000_000,
      used: 12_000_000_000,
      active: 10_000_000_000,
      available: 6_000_000_000,
      buffcache: 2_000_000_000,
      buffers: 500_000_000,
      cached: 1_500_000_000,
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
        size: 500_000_000_000,
        used: 200_000_000_000,
        available: 300_000_000_000,
        use: 40,
        mount: 'C:',
        rw: true,
      },
      {
        fs: '/',
        type: 'ext4',
        size: 100_000_000_000,
        used: 50_000_000_000,
        available: 50_000_000_000,
        use: 50,
        mount: '/',
        rw: true,
      },
      {
        fs: 'virtual',
        type: 'tmpfs',
        size: 0,
        used: 0,
        available: 0,
        use: 0,
        mount: '/dev/null',
        rw: true,
      },
    ]),
    osInfo: vi.fn(async () => ({
      platform: 'win32',
      distro: 'Microsoft Windows 11 Pro',
      release: '10.0.26100',
      codename: '',
      kernel: '10.0.26100',
      arch: 'x64',
      hostname: 'dev-host',
      fqdn: 'dev-host.local',
      codepage: '437',
      logofile: 'windows',
      serial: 'redacted',
      build: '26100',
      servicepack: '0.0',
      uefi: true,
      installDate: null,
      lastUpdate: null,
    })),
    time: vi.fn(async () => ({
      current: 1_700_000_000_000,
      uptime: 3600.9,
      timezone: 'UTC',
      timezoneName: 'UTC',
    })),
    processes: vi.fn(async () => ({
      all: 4,
      running: 1,
      blocked: 0,
      sleeping: 3,
      unknown: 0,
      list: [
        {
          pid: 10,
          parentPid: 1,
          name: 'node.exe',
          cpu: 12.345,
          cpuu: 10,
          cpus: 2.345,
          cpuTime: 100,
          mem: 1.5,
          priority: 8,
          memVsz: 200_000,
          memRss: 65_536,
          nice: 0,
          started: '',
          state: 'running',
          tty: '',
          user: 'dev',
          command: 'node --api-key=SUPER_SECRET_FLAG',
          params: '--token=SECRET_TOKEN',
          path: 'C:\\Program Files\\nodejs\\node.exe',
        },
        {
          pid: 20,
          parentPid: 1,
          name: 'dockerd.exe',
          cpu: 25.1,
          cpuu: 20,
          cpus: 5.1,
          cpuTime: 200,
          mem: 3.25,
          priority: 8,
          memVsz: 400_000,
          memRss: 131_072,
          nice: 0,
          started: '',
          state: 'sleeping',
          tty: '',
          user: 'system',
          command: 'dockerd',
          params: '',
          path: '',
        },
        {
          pid: 30,
          parentPid: 10,
          name: 'NodeWorker',
          cpu: 5.0,
          cpuu: 4,
          cpus: 1,
          cpuTime: 50,
          mem: 0.75,
          priority: 8,
          memVsz: 100_000,
          memRss: 32_768,
          nice: 0,
          started: '',
          state: 'sleeping',
          tty: '',
          user: 'dev',
          command: 'nodeworker',
          params: '',
          path: '',
        },
        {
          pid: 40,
          parentPid: 1,
          name: 'idle',
          cpu: Number.NaN,
          cpuu: 0,
          cpus: 0,
          cpuTime: null,
          mem: Number.POSITIVE_INFINITY,
          priority: 0,
          memVsz: 0,
          memRss: 0,
          nice: 0,
          started: '',
          state: '',
          tty: '',
          user: '',
          command: '',
          params: '',
          path: '',
        },
      ],
    })),
    ...overrides,
  };
}

describe('SystemService', () => {
  it('returns normalized CPU info and handles partial unavailable fields', async () => {
    const provider = createMockProvider();
    const service = new SystemService({ provider, cacheTtlMs: 0 });

    const info = await service.getCpuInfo();
    expect(info).toMatchObject({
      usagePercent: 34.57,
      cores: { logical: 16, physical: 8 },
      manufacturer: 'AMD',
      model: 'Ryzen 7 5800H',
      speedGhz: { current: 3.65, base: 3.2, max: 4.4 },
    });

    const partialProvider = createMockProvider({
      cpu: vi.fn(async () => {
        throw new Error('cpu metadata unavailable');
      }),
      cpuCurrentSpeed: vi.fn(async () => {
        throw new Error('speed unavailable');
      }),
    });
    const partialService = new SystemService({
      provider: partialProvider,
      cacheTtlMs: 0,
    });

    const partialInfo = await partialService.getCpuInfo();
    expect(partialInfo.usagePercent).toBe(34.57);
    expect(partialInfo.manufacturer).toBeNull();
    expect(partialInfo.model).toBeNull();
    expect(partialInfo.cores).toEqual({ logical: null, physical: null });
    expect(partialInfo.speedGhz).toEqual({
      current: null,
      base: null,
      max: null,
    });
  });

  it('throws DEPENDENCY_UNAVAILABLE when all CPU sources fail', async () => {
    const provider = createMockProvider({
      cpu: vi.fn(async () => {
        throw new Error('fail 1');
      }),
      currentLoad: vi.fn(async () => {
        throw new Error('fail 2');
      }),
      cpuCurrentSpeed: vi.fn(async () => {
        throw new Error('fail 3');
      }),
    });
    const service = new SystemService({ provider, cacheTtlMs: 0 });

    await expect(service.getCpuInfo()).rejects.toBeInstanceOf(AppError);
  });

  it('returns normalized memory info aligned on total - available', async () => {
    const service = new SystemService({
      provider: createMockProvider(),
      cacheTtlMs: 0,
    });

    const memory = await service.getMemoryInfo();
    expect(memory).toMatchObject({
      totalBytes: 16_000_000_000,
      availableBytes: 6_000_000_000,
      usedBytes: 10_000_000_000,
      usagePercent: 62.5,
    });
  });

  it('returns disk info excluding zero-size virtual mounts and computes totals', async () => {
    const service = new SystemService({
      provider: createMockProvider(),
      cacheTtlMs: 0,
    });

    const disk = await service.getDiskInfo();
    expect(disk.filesystems).toHaveLength(2);
    expect(disk.totals).toEqual({
      totalBytes: 600_000_000_000,
      usedBytes: 250_000_000_000,
      availableBytes: 350_000_000_000,
      usagePercent: 41.67,
    });
  });

  it('returns empty totals safely when no filesystems are reported', async () => {
    const service = new SystemService({
      provider: createMockProvider({
        fsSize: vi.fn(async () => []),
      }),
      cacheTtlMs: 0,
    });

    const disk = await service.getDiskInfo();
    expect(disk.filesystems).toEqual([]);
    expect(disk.totals).toEqual({
      totalBytes: 0,
      usedBytes: 0,
      availableBytes: 0,
      usagePercent: null,
    });
  });

  it('returns system info and handles missing time() gracefully', async () => {
    const service = new SystemService({
      provider: createMockProvider({
        time: vi.fn(async () => null),
      }),
      cacheTtlMs: 0,
    });

    const info = await service.getSystemInfo();
    expect(info).toMatchObject({
      os: {
        distro: 'Microsoft Windows 11 Pro',
        release: '10.0.26100',
        codename: null,
        kernel: '10.0.26100',
      },
      hostname: 'dev-host',
      platform: 'win32',
      architecture: 'x64',
      uptimeSeconds: null,
      timezone: null,
    });
  });

  it('paginates, sorts, filters processes and strips secret CLI arguments', async () => {
    const service = new SystemService({
      provider: createMockProvider(),
      cacheTtlMs: 0,
    });

    const page1 = await service.listProcesses({
      limit: 2,
      offset: 0,
      sortBy: 'cpu',
      sortOrder: 'desc',
    });

    expect(page1.pagination).toEqual({
      total: 4,
      limit: 2,
      offset: 0,
      returned: 2,
      hasMore: true,
    });
    expect(page1.processes.map((p) => p.pid)).toEqual([20, 10]);
    expect(page1.processes[1]?.memoryBytes).toBe(65_536 * 1024);

    const serialized = JSON.stringify(page1);
    expect(serialized).not.toContain('SUPER_SECRET_FLAG');
    expect(serialized).not.toContain('SECRET_TOKEN');

    const filtered = await service.listProcesses({
      filter: 'node',
      sortBy: 'pid',
      sortOrder: 'asc',
    });
    expect(filtered.processes.map((p) => p.name)).toEqual([
      'node.exe',
      'NodeWorker',
    ]);
    expect(filtered.pagination.hasMore).toBe(false);

    const invalidNumbers = await service.listProcesses({
      filter: 'idle',
    });
    expect(invalidNumbers.processes[0]).toMatchObject({
      pid: 40,
      cpuPercent: null,
      memoryPercent: null,
      state: null,
    });
  });

  it('returns partial getSystemMetrics snapshot when one metric fails', async () => {
    const service = new SystemService({
      provider: createMockProvider({
        mem: vi.fn(async () => {
          throw new Error('raw internal OS error SECRET');
        }),
      }),
      cacheTtlMs: 0,
    });

    const snapshot = await service.getSystemMetrics();
    expect(snapshot.partial).toBe(true);
    expect(snapshot.cpu).not.toBeNull();
    expect(snapshot.disk).not.toBeNull();
    expect(snapshot.system).not.toBeNull();
    expect(snapshot.memory).toBeNull();
    expect(snapshot.errors['memory']).toBe(
      'Memory metrics are currently unavailable.',
    );
    expect(JSON.stringify(snapshot)).not.toContain('SECRET');
  });

  it('caches repeated queries within TTL and deduplicates concurrent requests', async () => {
    let clock = 1_000;
    const memFn = vi.fn(async () => ({
      total: 1000,
      free: 400,
      used: 600,
      active: 600,
      available: 400,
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
    }));

    const service = new SystemService({
      provider: createMockProvider({ mem: memFn }),
      cacheTtlMs: 2_000,
      now: () => clock,
    });

    await Promise.all([service.getMemoryInfo(), service.getMemoryInfo()]);
    expect(memFn).toHaveBeenCalledTimes(1);

    clock += 1_000;
    await service.getMemoryInfo();
    expect(memFn).toHaveBeenCalledTimes(1);

    clock += 1_500;
    await service.getMemoryInfo();
    expect(memFn).toHaveBeenCalledTimes(2);
  });

  it('times out slow provider queries cleanly', async () => {
    const service = new SystemService({
      provider: createMockProvider({
        mem: () => new Promise(() => undefined),
      }),
      timeoutMs: 25,
      cacheTtlMs: 0,
    });

    await expect(service.getMemoryInfo()).rejects.toThrowError(/Timed out/);
  });
});
