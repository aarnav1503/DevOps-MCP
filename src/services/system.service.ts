import os from 'node:os';
import type { Logger } from 'pino';
import * as si from 'systeminformation';
import { AppError } from '../utils/errors.js';

export const DEFAULT_METRIC_TIMEOUT_MS = 10_000;
export const DEFAULT_CACHE_TTL_MS = 2_000;
export const DEFAULT_PROCESS_LIMIT = 25;
export const MAX_PROCESS_LIMIT = 100;
export const MAX_PROCESS_OFFSET = 10_000;
const MAX_PROCESS_NAME_LENGTH = 256;
const KIB_IN_BYTES = 1024;

export type ProcessSortBy = 'cpu' | 'memory' | 'pid' | 'name';
export type SortOrder = 'asc' | 'desc';

export interface CpuInfo {
  usagePercent: number | null;
  cores: {
    logical: number | null;
    physical: number | null;
  };
  manufacturer: string | null;
  model: string | null;
  speedGhz: {
    current: number | null;
    base: number | null;
    max: number | null;
  };
  timestamp: string;
}

export interface MemoryInfo {
  totalBytes: number | null;
  usedBytes: number | null;
  availableBytes: number | null;
  usagePercent: number | null;
  timestamp: string;
}

export interface DiskFilesystemInfo {
  fs: string;
  type: string | null;
  mount: string;
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  usagePercent: number | null;
}

export interface DiskInfo {
  filesystems: DiskFilesystemInfo[];
  totals: {
    totalBytes: number;
    usedBytes: number;
    availableBytes: number;
    usagePercent: number | null;
  };
  timestamp: string;
}

export interface SystemInfo {
  os: {
    distro: string | null;
    release: string | null;
    codename: string | null;
    kernel: string | null;
  };
  hostname: string | null;
  platform: string | null;
  architecture: string | null;
  uptimeSeconds: number | null;
  timezone: string | null;
  timestamp: string;
}

export interface ProcessInfo {
  pid: number;
  parentPid: number | null;
  name: string;
  cpuPercent: number | null;
  memoryPercent: number | null;
  memoryBytes: number | null;
  state: string | null;
}

export interface ListProcessesOptions {
  limit?: number | undefined;
  offset?: number | undefined;
  sortBy?: ProcessSortBy | undefined;
  sortOrder?: SortOrder | undefined;
  filter?: string | undefined;
}

export interface ProcessListResult {
  processes: ProcessInfo[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    returned: number;
    hasMore: boolean;
  };
  summary: {
    all: number;
    running: number;
    blocked: number;
    sleeping: number;
    unknown: number;
  };
  timestamp: string;
}

export interface SystemMetricsSnapshot {
  partial: boolean;
  cpu: CpuInfo | null;
  memory: MemoryInfo | null;
  disk: DiskInfo | null;
  system: SystemInfo | null;
  errors: Record<string, string>;
  timestamp: string;
}

/**
 * Minimal adapter interface around `systeminformation` so business logic is
 * cleanly decoupled and unit-testable without invoking real OS queries.
 */
export interface SystemInfoProvider {
  cpu(): ReturnType<typeof si.cpu>;
  currentLoad(): ReturnType<typeof si.currentLoad>;
  cpuCurrentSpeed(): ReturnType<typeof si.cpuCurrentSpeed>;
  mem(): ReturnType<typeof si.mem>;
  fsSize(): ReturnType<typeof si.fsSize>;
  osInfo(): ReturnType<typeof si.osInfo>;
  time(): ReturnType<typeof si.time>;
  processes(): ReturnType<typeof si.processes>;
}

const defaultProvider: SystemInfoProvider = {
  cpu: () => si.cpu(),
  currentLoad: () => si.currentLoad(),
  cpuCurrentSpeed: () => si.cpuCurrentSpeed(),
  mem: () => si.mem(),
  fsSize: () => si.fsSize(),
  osInfo: () => si.osInfo(),
  time: () => si.time(),
  processes: () => si.processes(),
};

export interface SystemServiceOptions {
  provider?: SystemInfoProvider;
  logger?: Logger;
  timeoutMs?: number;
  cacheTtlMs?: number;
  now?: () => number;
}

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function finiteNonNegativeOrNull(value: unknown): number | null {
  const num = finiteOrNull(value);
  return num !== null && num >= 0 ? num : null;
}

function finitePositiveOrNull(value: unknown): number | null {
  const num = finiteOrNull(value);
  return num !== null && num > 0 ? num : null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clampPercent(value: unknown): number | null {
  const num = finiteOrNull(value);
  if (num === null) {
    return null;
  }
  return round2(Math.min(100, Math.max(0, num)));
}

function computeUsagePercent(
  used: number | null,
  total: number | null,
): number | null {
  if (used === null || total === null || total <= 0) {
    return null;
  }
  return clampPercent((used / total) * 100);
}

function nonEmptyOrNull(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function safeMetricErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    return error.toPublicMessage();
  }
  return 'Metric collection failed.';
}

async function withTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(
        new AppError({
          code: 'DEPENDENCY_UNAVAILABLE',
          message: `Timed out collecting ${label} after ${timeoutMs}ms`,
          expose: true,
        }),
      );
    }, timeoutMs);
    timer.unref?.();
  });

  try {
    return await Promise.race([operation(), timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export class SystemService {
  private readonly provider: SystemInfoProvider;
  private readonly logger: Logger | undefined;
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly now: () => number;
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(options: SystemServiceOptions = {}) {
    this.provider = options.provider ?? defaultProvider;
    this.logger = options.logger;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_METRIC_TIMEOUT_MS;
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.now = options.now ?? (() => Date.now());
  }

  public clearCache(): void {
    this.cache.clear();
  }

  private timestampIso(): string {
    return new Date(this.now()).toISOString();
  }

  private async cached<T>(key: string, loader: () => Promise<T>): Promise<T> {
    if (this.cacheTtlMs > 0) {
      const hit = this.cache.get(key) as CacheEntry<T> | undefined;
      if (hit !== undefined && hit.expiresAtMs > this.now()) {
        return hit.value;
      }
    }

    const pending = this.inFlight.get(key) as Promise<T> | undefined;
    if (pending !== undefined) {
      return pending;
    }

    const promise = loader()
      .then((value) => {
        if (this.cacheTtlMs > 0) {
          this.cache.set(key, {
            value,
            expiresAtMs: this.now() + this.cacheTtlMs,
          });
        }
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  private async runQuery<T>(
    label: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    return withTimeout(operation, this.timeoutMs, label);
  }

  public async getCpuInfo(): Promise<CpuInfo> {
    return this.cached('cpu', async () => {
      const [cpuResult, loadResult, speedResult] = await Promise.allSettled([
        this.runQuery('cpu info', () => this.provider.cpu()),
        this.runQuery('cpu load', () => this.provider.currentLoad()),
        this.runQuery('cpu speed', () => this.provider.cpuCurrentSpeed()),
      ]);

      if (cpuResult.status === 'rejected') {
        this.logger?.warn(
          { err: cpuResult.reason, metric: 'cpu' },
          'Failed to collect static CPU info',
        );
      }
      if (loadResult.status === 'rejected') {
        this.logger?.warn(
          { err: loadResult.reason, metric: 'cpu_load' },
          'Failed to collect CPU load',
        );
      }
      if (speedResult.status === 'rejected') {
        this.logger?.warn(
          { err: speedResult.reason, metric: 'cpu_speed' },
          'Failed to collect CPU speed',
        );
      }

      if (
        cpuResult.status === 'rejected' &&
        loadResult.status === 'rejected' &&
        speedResult.status === 'rejected'
      ) {
        throw new AppError({
          code: 'DEPENDENCY_UNAVAILABLE',
          message: 'CPU metrics are currently unavailable.',
          expose: true,
        });
      }

      const cpuData = cpuResult.status === 'fulfilled' ? cpuResult.value : null;
      const loadData =
        loadResult.status === 'fulfilled' ? loadResult.value : null;
      const speedData =
        speedResult.status === 'fulfilled' ? speedResult.value : null;

      const baseSpeed = finitePositiveOrNull(cpuData?.speed);
      const maxSpeed =
        finitePositiveOrNull(cpuData?.speedMax) ??
        finitePositiveOrNull(speedData?.max);
      const currentSpeed =
        finitePositiveOrNull(speedData?.avg) ?? baseSpeed;

      return {
        usagePercent: clampPercent(loadData?.currentLoad),
        cores: {
          logical: finitePositiveOrNull(cpuData?.cores),
          physical: finitePositiveOrNull(cpuData?.physicalCores),
        },
        manufacturer: nonEmptyOrNull(cpuData?.manufacturer),
        model: nonEmptyOrNull(cpuData?.brand) ?? nonEmptyOrNull(cpuData?.model),
        speedGhz: {
          current: currentSpeed !== null ? round2(currentSpeed) : null,
          base: baseSpeed !== null ? round2(baseSpeed) : null,
          max: maxSpeed !== null ? round2(maxSpeed) : null,
        },
        timestamp: this.timestampIso(),
      };
    });
  }

  public async getMemoryInfo(): Promise<MemoryInfo> {
    return this.cached('memory', async () => {
      let raw: Awaited<ReturnType<SystemInfoProvider['mem']>>;
      try {
        raw = await this.runQuery('memory info', () => this.provider.mem());
      } catch (error) {
        this.logger?.warn(
          { err: error, metric: 'memory' },
          'Failed to collect memory info',
        );
        throw error instanceof AppError
          ? error
          : new AppError({
              code: 'DEPENDENCY_UNAVAILABLE',
              message: 'Memory metrics are currently unavailable.',
              expose: true,
              cause: error,
            });
      }

      const totalBytes = finitePositiveOrNull(raw.total);
      const availableBytes =
        finiteNonNegativeOrNull(raw.available) ??
        finiteNonNegativeOrNull(raw.free);
      const rawUsed = finiteNonNegativeOrNull(raw.used);

      // Computing used = total - available keeps Windows and Linux semantics
      // aligned (excluding reclaimable OS cache when `available` is reported).
      const usedBytes =
        totalBytes !== null &&
        availableBytes !== null &&
        availableBytes <= totalBytes
          ? totalBytes - availableBytes
          : rawUsed;

      return {
        totalBytes,
        usedBytes,
        availableBytes,
        usagePercent: computeUsagePercent(usedBytes, totalBytes),
        timestamp: this.timestampIso(),
      };
    });
  }

  public async getDiskInfo(): Promise<DiskInfo> {
    return this.cached('disk', async () => {
      let rawList: Awaited<ReturnType<SystemInfoProvider['fsSize']>>;
      try {
        rawList = await this.runQuery('disk info', () =>
          this.provider.fsSize(),
        );
      } catch (error) {
        this.logger?.warn(
          { err: error, metric: 'disk' },
          'Failed to collect disk info',
        );
        throw error instanceof AppError
          ? error
          : new AppError({
              code: 'DEPENDENCY_UNAVAILABLE',
              message: 'Disk metrics are currently unavailable.',
              expose: true,
              cause: error,
            });
      }

      const filesystems: DiskFilesystemInfo[] = [];

      for (const entry of Array.isArray(rawList) ? rawList : []) {
        const totalBytes = finitePositiveOrNull(entry.size);
        if (totalBytes === null) {
          continue;
        }

        const usedBytes = Math.min(
          totalBytes,
          finiteNonNegativeOrNull(entry.used) ?? 0,
        );
        const availableBytes =
          finiteNonNegativeOrNull(entry.available) ??
          Math.max(0, totalBytes - usedBytes);
        const mount = nonEmptyOrNull(entry.mount) ?? 'unknown';
        const fs = nonEmptyOrNull(entry.fs) ?? mount;

        filesystems.push({
          fs,
          type: nonEmptyOrNull(entry.type),
          mount,
          totalBytes,
          usedBytes,
          availableBytes,
          usagePercent:
            computeUsagePercent(usedBytes, totalBytes) ??
            clampPercent(entry.use),
        });
      }

      let totalBytes = 0;
      let usedBytes = 0;
      let availableBytes = 0;
      for (const disk of filesystems) {
        totalBytes += disk.totalBytes;
        usedBytes += disk.usedBytes;
        availableBytes += disk.availableBytes;
      }

      return {
        filesystems,
        totals: {
          totalBytes,
          usedBytes,
          availableBytes,
          usagePercent: computeUsagePercent(usedBytes, totalBytes),
        },
        timestamp: this.timestampIso(),
      };
    });
  }

  public async getSystemInfo(): Promise<SystemInfo> {
    return this.cached('system', async () => {
      const [osResult, timeResult] = await Promise.allSettled([
        this.runQuery('os info', () => this.provider.osInfo()),
        this.runQuery('uptime info', () => this.provider.time()),
      ]);

      if (osResult.status === 'rejected') {
        this.logger?.warn(
          { err: osResult.reason, metric: 'os' },
          'Failed to collect OS info',
        );
      }
      if (timeResult.status === 'rejected') {
        this.logger?.warn(
          { err: timeResult.reason, metric: 'time' },
          'Failed to collect system uptime',
        );
      }

      if (osResult.status === 'rejected' && timeResult.status === 'rejected') {
        throw new AppError({
          code: 'DEPENDENCY_UNAVAILABLE',
          message: 'System information is currently unavailable.',
          expose: true,
        });
      }

      const osData = osResult.status === 'fulfilled' ? osResult.value : null;
      const timeData =
        timeResult.status === 'fulfilled' ? timeResult.value : null;
      const rawUptime =
        timeResult.status === 'rejected'
          ? finiteNonNegativeOrNull(os.uptime())
          : finiteNonNegativeOrNull(timeData?.uptime);
      const useOsFallback = osResult.status === 'rejected';

      return {
        os: {
          distro: nonEmptyOrNull(osData?.distro),
          release:
            nonEmptyOrNull(osData?.release) ??
            (useOsFallback ? nonEmptyOrNull(os.release()) : null),
          codename: nonEmptyOrNull(osData?.codename),
          kernel: nonEmptyOrNull(osData?.kernel),
        },
        hostname:
          nonEmptyOrNull(osData?.hostname) ??
          (useOsFallback ? nonEmptyOrNull(os.hostname()) : null),
        platform:
          nonEmptyOrNull(osData?.platform) ??
          (useOsFallback ? nonEmptyOrNull(os.platform()) : null),
        architecture:
          nonEmptyOrNull(osData?.arch) ??
          (useOsFallback ? nonEmptyOrNull(os.arch()) : null),
        uptimeSeconds: rawUptime !== null ? Math.floor(rawUptime) : null,
        timezone: nonEmptyOrNull(timeData?.timezone),
        timestamp: this.timestampIso(),
      };
    });
  }

  public async listProcesses(
    options: ListProcessesOptions = {},
  ): Promise<ProcessListResult> {
    const limit = Math.min(
      MAX_PROCESS_LIMIT,
      Math.max(1, Math.trunc(options.limit ?? DEFAULT_PROCESS_LIMIT)),
    );
    const offset = Math.min(
      MAX_PROCESS_OFFSET,
      Math.max(0, Math.trunc(options.offset ?? 0)),
    );
    const sortBy: ProcessSortBy = options.sortBy ?? 'cpu';
    const sortOrder: SortOrder = options.sortOrder ?? 'desc';
    const filter = options.filter?.trim().toLowerCase() ?? '';

    const raw = await this.cached('processes', async () => {
      try {
        return await this.runQuery('processes', () =>
          this.provider.processes(),
        );
      } catch (error) {
        this.logger?.warn(
          { err: error, metric: 'processes' },
          'Failed to collect process list',
        );
        throw error instanceof AppError
          ? error
          : new AppError({
              code: 'DEPENDENCY_UNAVAILABLE',
              message: 'Process metrics are currently unavailable.',
              expose: true,
              cause: error,
            });
      }
    });

    // Exclude command/params/path strings so CLI arguments that may contain
    // secrets are never exposed to the AI client.
    const mapped: ProcessInfo[] = (Array.isArray(raw.list) ? raw.list : [])
      .map((proc) => {
        const pid = finiteNonNegativeOrNull(proc.pid);
        if (pid === null) {
          return null;
        }
        const rawCpu = finiteNonNegativeOrNull(proc.cpu);
        const rawRssKib = finiteNonNegativeOrNull(proc.memRss);
        const rawName = nonEmptyOrNull(proc.name) ?? 'unknown';

        return {
          pid: Math.trunc(pid),
          parentPid:
            finiteNonNegativeOrNull(proc.parentPid) !== null
              ? Math.trunc(proc.parentPid)
              : null,
          name: rawName.slice(0, MAX_PROCESS_NAME_LENGTH),
          cpuPercent: rawCpu !== null ? round2(rawCpu) : null,
          memoryPercent: clampPercent(proc.mem),
          memoryBytes:
            rawRssKib !== null ? Math.round(rawRssKib * KIB_IN_BYTES) : null,
          state: nonEmptyOrNull(proc.state),
        } satisfies ProcessInfo;
      })
      .filter((proc): proc is ProcessInfo => proc !== null);

    const filtered =
      filter.length > 0
        ? mapped.filter((proc) => proc.name.toLowerCase().includes(filter))
        : mapped;

    const direction = sortOrder === 'asc' ? 1 : -1;
    const sorted = [...filtered].sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'cpu':
          comparison = (a.cpuPercent ?? -1) - (b.cpuPercent ?? -1);
          break;
        case 'memory':
          comparison = (a.memoryBytes ?? -1) - (b.memoryBytes ?? -1);
          break;
        case 'pid':
          comparison = a.pid - b.pid;
          break;
        case 'name':
          comparison = a.name.localeCompare(b.name);
          break;
      }
      if (comparison !== 0) {
        return comparison * direction;
      }
      return a.pid - b.pid;
    });

    const page = sorted.slice(offset, offset + limit);

    return {
      processes: page,
      pagination: {
        total: sorted.length,
        limit,
        offset,
        returned: page.length,
        hasMore: offset + page.length < sorted.length,
      },
      summary: {
        all: finiteNonNegativeOrNull(raw.all) ?? mapped.length,
        running: finiteNonNegativeOrNull(raw.running) ?? 0,
        blocked: finiteNonNegativeOrNull(raw.blocked) ?? 0,
        sleeping: finiteNonNegativeOrNull(raw.sleeping) ?? 0,
        unknown: finiteNonNegativeOrNull(raw.unknown) ?? 0,
      },
      timestamp: this.timestampIso(),
    };
  }

  public async getSystemMetrics(): Promise<SystemMetricsSnapshot> {
    const [cpuResult, memoryResult, diskResult, systemResult] =
      await Promise.allSettled([
        this.getCpuInfo(),
        this.getMemoryInfo(),
        this.getDiskInfo(),
        this.getSystemInfo(),
      ]);

    const errors: Record<string, string> = {};

    const cpu = cpuResult.status === 'fulfilled' ? cpuResult.value : null;
    if (cpuResult.status === 'rejected') {
      errors['cpu'] = safeMetricErrorMessage(cpuResult.reason);
    }

    const memory =
      memoryResult.status === 'fulfilled' ? memoryResult.value : null;
    if (memoryResult.status === 'rejected') {
      errors['memory'] = safeMetricErrorMessage(memoryResult.reason);
    }

    const disk = diskResult.status === 'fulfilled' ? diskResult.value : null;
    if (diskResult.status === 'rejected') {
      errors['disk'] = safeMetricErrorMessage(diskResult.reason);
    }

    const system =
      systemResult.status === 'fulfilled' ? systemResult.value : null;
    if (systemResult.status === 'rejected') {
      errors['system'] = safeMetricErrorMessage(systemResult.reason);
    }

    return {
      partial: Object.keys(errors).length > 0,
      cpu,
      memory,
      disk,
      system,
      errors,
      timestamp: this.timestampIso(),
    };
  }
}
