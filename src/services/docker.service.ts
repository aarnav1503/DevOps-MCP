import Dockerode from 'dockerode';
import type { Logger } from 'pino';
import { AppError } from '../utils/errors.js';

export const DEFAULT_DOCKER_TIMEOUT_MS = 10_000;
export const DEFAULT_CONTAINER_LIMIT = 25;
export const MAX_CONTAINER_LIMIT = 100;
export const MAX_CONTAINER_OFFSET = 10_000;
export const DEFAULT_LOG_TAIL = 100;
export const MAX_LOG_TAIL = 1_000;
export const DEFAULT_LOG_MAX_BYTES = 16_384;
export const MIN_LOG_MAX_BYTES = 1_024;
export const MAX_LOG_MAX_BYTES = 65_536;

const CONTAINER_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
const SENSITIVE_KEY_PATTERN =
  /(token|secret|password|passwd|api[-_]?key|auth|credential|cookie|private[-_]?key)/i;
const LEADING_TIMESTAMP_PATTERN =
  /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)\s(.*)$/;

export type ContainerStatusFilter =
  | 'all'
  | 'running'
  | 'exited'
  | 'paused'
  | 'created'
  | 'restarting'
  | 'dead';

export type LogStreamFilter = 'both' | 'stdout' | 'stderr';

export interface ContainerPortInfo {
  privatePort: number;
  publicPort: number | null;
  type: string;
}

export interface ContainerSummary {
  id: string;
  shortId: string;
  name: string;
  image: string;
  state: string;
  status: string;
  createdAt: string | null;
  ports: ContainerPortInfo[];
}

export interface ListContainersOptions {
  status?: ContainerStatusFilter | undefined;
  nameFilter?: string | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
}

export interface ContainerListResult {
  containers: ContainerSummary[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    returned: number;
    hasMore: boolean;
  };
  timestamp: string;
}

export interface ContainerMountSummary {
  type: string | null;
  destination: string;
  readOnly: boolean;
}

export interface ContainerInspection {
  id: string;
  shortId: string;
  name: string;
  image: string;
  createdAt: string | null;
  platform: string | null;
  state: {
    status: string | null;
    running: boolean;
    paused: boolean;
    restarting: boolean;
    oomKilled: boolean;
    exitCode: number | null;
    startedAt: string | null;
    finishedAt: string | null;
    restartCount: number;
    healthStatus: string | null;
  };
  config: {
    hostname: string | null;
    user: string | null;
    tty: boolean;
    restartPolicy: {
      name: string | null;
      maximumRetryCount: number | null;
    };
    labels: Record<string, string>;
    envRedacted: true;
    sensitiveFieldsOmitted: string[];
  };
  network: {
    networkMode: string | null;
    ports: Record<string, Array<{ hostPort: string }>>;
    networks: Record<
      string,
      {
        ipAddress: string | null;
        gateway: string | null;
        aliases: string[];
      }
    >;
  };
  resources: {
    memoryLimitBytes: number | null;
    memoryReservationBytes: number | null;
    cpuQuota: number | null;
    cpuPeriod: number | null;
    cpuShares: number | null;
    nanoCpus: number | null;
    pidsLimit: number | null;
  };
  mounts: ContainerMountSummary[];
  timestamp: string;
}

export interface ContainerLogEntry {
  stream: 'stdout' | 'stderr';
  timestamp: string | null;
  message: string;
}

export interface GetContainerLogsOptions {
  stream?: LogStreamFilter | undefined;
  tail?: number | undefined;
  timestamps?: boolean | undefined;
  sinceSeconds?: number | undefined;
  maxBytes?: number | undefined;
}

export interface ContainerLogsResult {
  containerId: string;
  stream: LogStreamFilter;
  timestamps: boolean;
  tail: number;
  maxBytes: number;
  bytesReturned: number;
  truncated: boolean;
  lineCount: number;
  entries: ContainerLogEntry[];
  timestamp: string;
}

export interface ContainerStatsResult {
  containerId: string;
  cpu: {
    usagePercent: number | null;
    onlineCpus: number | null;
    containerDelta: number | null;
    systemDelta: number | null;
  };
  memory: {
    usageBytes: number | null;
    limitBytes: number | null;
    cacheBytes: number | null;
    usagePercent: number | null;
  };
  network: {
    rxBytes: number;
    txBytes: number;
    interfaces: Record<string, { rxBytes: number; txBytes: number }>;
  };
  blockIo: {
    readBytes: number;
    writeBytes: number;
  };
  pids: {
    current: number | null;
    limit: number | null;
  };
  readAt: string | null;
  timestamp: string;
}

/**
 * Strictly read-only adapter around Docker Engine API operations.
 * Mutating methods (restart, stop, remove, exec) are intentionally excluded.
 */
export interface DockerClientAdapter {
  ping(): Promise<unknown>;
  listContainers(options: {
    all: boolean;
  }): Promise<Dockerode.ContainerInfo[]>;
  inspectContainer(id: string): Promise<Dockerode.ContainerInspectInfo>;
  getContainerLogs(
    id: string,
    options: {
      stdout: boolean;
      stderr: boolean;
      tail: number;
      timestamps: boolean;
      since?: number;
    },
  ): Promise<Buffer>;
  getContainerStats(id: string): Promise<Dockerode.ContainerStats>;
}

export interface DockerConnectionConfig {
  dockerHost?: string | undefined;
  socketPath?: string | undefined;
  timeoutMs?: number | undefined;
  platform?: NodeJS.Platform;
}

export interface DockerServiceOptions extends DockerConnectionConfig {
  adapter?: DockerClientAdapter;
  logger?: Logger;
  now?: () => number;
}

export function validateContainerId(rawId: string): string {
  const trimmed = rawId.trim();
  if (!CONTAINER_ID_PATTERN.test(trimmed) || trimmed.includes('..')) {
    throw new AppError({
      code: 'INVALID_INPUT',
      message: 'Invalid container identifier.',
      expose: true,
    });
  }
  return trimmed;
}

export function buildDockerodeOptions(
  config: DockerConnectionConfig = {},
): Dockerode.DockerOptions {
  const timeout = config.timeoutMs ?? DEFAULT_DOCKER_TIMEOUT_MS;
  const platform = config.platform ?? process.platform;

  if (config.socketPath !== undefined && config.socketPath.trim().length > 0) {
    return {
      socketPath: config.socketPath.trim(),
      timeout,
    };
  }

  if (config.dockerHost !== undefined && config.dockerHost.trim().length > 0) {
    const rawHost = config.dockerHost.trim();
    const lower = rawHost.toLowerCase();

    if (lower.startsWith('unix://')) {
      const socketPath = rawHost.slice('unix://'.length);
      if (socketPath.length === 0) {
        throw new AppError({
          code: 'CONFIG_ERROR',
          message: 'Invalid Docker host configuration.',
          expose: true,
        });
      }
      return { socketPath, timeout };
    }

    if (lower.startsWith('npipe://')) {
      const pipePath = rawHost.slice('npipe://'.length);
      if (pipePath.length === 0) {
        throw new AppError({
          code: 'CONFIG_ERROR',
          message: 'Invalid Docker host configuration.',
          expose: true,
        });
      }
      return { socketPath: pipePath, timeout };
    }

    let parsed: URL;
    try {
      parsed = new URL(rawHost);
    } catch {
      throw new AppError({
        code: 'CONFIG_ERROR',
        message: 'Invalid Docker host configuration.',
        expose: true,
      });
    }

    if (parsed.username !== '' || parsed.password !== '') {
      throw new AppError({
        code: 'CONFIG_ERROR',
        message: 'Docker host URL must not embed credentials.',
        expose: true,
      });
    }

    if (
      parsed.protocol !== 'tcp:' &&
      parsed.protocol !== 'http:' &&
      parsed.protocol !== 'https:'
    ) {
      throw new AppError({
        code: 'CONFIG_ERROR',
        message: 'Unsupported Docker host protocol.',
        expose: true,
      });
    }

    const protocol = parsed.protocol === 'https:' ? 'https' : 'http';
    const port =
      parsed.port.length > 0
        ? Number(parsed.port)
        : protocol === 'https'
          ? 2376
          : 2375;

    return {
      protocol,
      host: parsed.hostname,
      port,
      timeout,
    };
  }

  return {
    socketPath:
      platform === 'win32'
        ? '//./pipe/docker_engine'
        : '/var/run/docker.sock',
    timeout,
  };
}

export function createDockerodeAdapter(
  config: DockerConnectionConfig = {},
): DockerClientAdapter {
  const client = new Dockerode(buildDockerodeOptions(config));

  return {
    ping: () => client.ping(),
    listContainers: (options) => client.listContainers({ all: options.all }),
    inspectContainer: (id) => client.getContainer(id).inspect(),
    getContainerLogs: async (id, options) => {
      const container = client.getContainer(id);
      const result = await container.logs({
        follow: false,
        stdout: options.stdout,
        stderr: options.stderr,
        tail: options.tail,
        timestamps: options.timestamps,
        ...(options.since !== undefined ? { since: options.since } : {}),
      });
      return Buffer.isBuffer(result) ? result : Buffer.from(String(result), 'utf8');
    },
    getContainerStats: async (id) => {
      const stats = await client.getContainer(id).stats({ stream: false });
      return stats as Dockerode.ContainerStats;
    },
  };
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

function nonEmptyOrNull(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeContainerName(name: string | undefined): string {
  if (typeof name !== 'string' || name.length === 0) {
    return 'unknown';
  }
  return name.startsWith('/') ? name.slice(1) : name;
}

function normalizeTimestamp(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return new Date(value * 1000).toISOString();
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0 || trimmed.startsWith('0001-01-01')) {
      return null;
    }
    return trimmed;
  }
  return null;
}

function redactLabels(
  rawLabels: Record<string, string> | undefined | null,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (rawLabels === undefined || rawLabels === null) {
    return result;
  }
  for (const [key, value] of Object.entries(rawLabels)) {
    result[key] = SENSITIVE_KEY_PATTERN.test(key) ? '[REDACTED]' : value;
  }
  return result;
}

function extractErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

function extractStatusCode(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const statusCode = (error as { statusCode?: unknown }).statusCode;
  return typeof statusCode === 'number' ? statusCode : undefined;
}

function mapDockerError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const statusCode = extractStatusCode(error);
  if (statusCode === 404) {
    return new AppError({
      code: 'NOT_FOUND',
      message: 'Container not found.',
      expose: true,
      cause: error,
    });
  }

  const code = extractErrorCode(error);
  if (code === 'EACCES' || code === 'EPERM') {
    return new AppError({
      code: 'DEPENDENCY_UNAVAILABLE',
      message: 'Docker Engine access was denied. Check daemon permissions.',
      expose: true,
      cause: error,
    });
  }

  if (
    code === 'ENOENT' ||
    code === 'ECONNREFUSED' ||
    code === 'EPIPE' ||
    code === 'ETIMEDOUT' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENOTFOUND' ||
    code === 'ECONNRESET'
  ) {
    return new AppError({
      code: 'DEPENDENCY_UNAVAILABLE',
      message: 'Docker Engine is unavailable or unreachable.',
      expose: true,
      cause: error,
    });
  }

  return new AppError({
    code: 'INTERNAL_ERROR',
    message: 'Docker operation failed.',
    expose: false,
    cause: error,
  });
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
          message: `Timed out waiting for Docker ${label} after ${timeoutMs}ms`,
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

function splitLineTimestamp(
  line: string,
  expectTimestamp: boolean,
): { timestamp: string | null; message: string } {
  if (!expectTimestamp) {
    return { timestamp: null, message: line };
  }
  const match = LEADING_TIMESTAMP_PATTERN.exec(line);
  if (match === null) {
    return { timestamp: null, message: line };
  }
  return {
    timestamp: match[1] ?? null,
    message: match[2] ?? '',
  };
}

function isMultiplexedDockerBuffer(buffer: Buffer): boolean {
  if (buffer.length < 8) {
    return false;
  }
  let offset = 0;
  let frames = 0;
  while (offset + 8 <= buffer.length) {
    const streamType = buffer[offset];
    if (
      (streamType !== 0 && streamType !== 1 && streamType !== 2) ||
      buffer[offset + 1] !== 0 ||
      buffer[offset + 2] !== 0 ||
      buffer[offset + 3] !== 0
    ) {
      return false;
    }
    const payloadLength = buffer.readUInt32BE(offset + 4);
    if (offset + 8 + payloadLength > buffer.length) {
      return false;
    }
    offset += 8 + payloadLength;
    frames++;
  }
  return frames > 0 && offset === buffer.length;
}

/**
 * Parse raw Docker log bytes (either 8-byte multiplexed frames for non-TTY
 * containers or plain UTF-8 text for TTY containers) into structured entries.
 */
export function parseDockerLogs(
  buffer: Buffer,
  options: {
    tty: boolean;
    requestedStream: LogStreamFilter;
    timestamps: boolean;
    maxBytes: number;
  },
): {
  entries: ContainerLogEntry[];
  bytesReturned: number;
  truncated: boolean;
} {
  const rawEntries: ContainerLogEntry[] = [];

  const pushChunk = (stream: 'stdout' | 'stderr', text: string): void => {
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      if (line.length === 0) {
        continue;
      }
      const parsed = splitLineTimestamp(line, options.timestamps);
      rawEntries.push({
        stream,
        timestamp: parsed.timestamp,
        message: parsed.message,
      });
    }
  };

  if (!options.tty && isMultiplexedDockerBuffer(buffer)) {
    let offset = 0;
    while (offset + 8 <= buffer.length) {
      const streamByte = buffer[offset];
      const payloadLength = buffer.readUInt32BE(offset + 4);
      const payload = buffer
        .subarray(offset + 8, offset + 8 + payloadLength)
        .toString('utf8');
      const stream: 'stdout' | 'stderr' = streamByte === 2 ? 'stderr' : 'stdout';
      pushChunk(stream, payload);
      offset += 8 + payloadLength;
    }
  } else {
    const fallbackStream: 'stdout' | 'stderr' =
      options.requestedStream === 'stderr' ? 'stderr' : 'stdout';
    pushChunk(fallbackStream, buffer.toString('utf8'));
  }

  // Keep the most recent log entries when truncating to maxBytes.
  let totalBytes = 0;
  let truncated = false;
  const keptReversed: ContainerLogEntry[] = [];

  for (let i = rawEntries.length - 1; i >= 0; i--) {
    const entry = rawEntries[i];
    if (entry === undefined) {
      continue;
    }
    const entryBytes = Buffer.byteLength(entry.message, 'utf8') + 1;

    if (totalBytes + entryBytes > options.maxBytes) {
      truncated = true;
      if (keptReversed.length === 0) {
        const safeSlice = Buffer.from(entry.message, 'utf8')
          .subarray(Math.max(0, Buffer.byteLength(entry.message, 'utf8') - options.maxBytes))
          .toString('utf8');
        keptReversed.push({
          ...entry,
          message: safeSlice,
        });
        totalBytes = Buffer.byteLength(safeSlice, 'utf8');
      }
      break;
    }

    keptReversed.push(entry);
    totalBytes += entryBytes;
  }

  return {
    entries: keptReversed.reverse(),
    bytesReturned: totalBytes,
    truncated,
  };
}

export class DockerService {
  private readonly adapter: DockerClientAdapter;
  private readonly logger: Logger | undefined;
  private readonly timeoutMs: number;
  private readonly now: () => number;

  constructor(options: DockerServiceOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? DEFAULT_DOCKER_TIMEOUT_MS;
    this.logger = options.logger;
    this.now = options.now ?? (() => Date.now());
    this.adapter =
      options.adapter ??
      createDockerodeAdapter({
        dockerHost: options.dockerHost,
        socketPath: options.socketPath,
        timeoutMs: this.timeoutMs,
        ...(options.platform !== undefined ? { platform: options.platform } : {}),
      });
  }

  private timestampIso(): string {
    return new Date(this.now()).toISOString();
  }

  private async runOperation<T>(
    label: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    try {
      return await withTimeout(operation, this.timeoutMs, label);
    } catch (error) {
      const mapped = mapDockerError(error);
      this.logger?.warn(
        { err: mapped, code: mapped.code, operation: label },
        'Docker operation failed',
      );
      throw mapped;
    }
  }

  public async checkConnection(): Promise<{ reachable: true }> {
    await this.runOperation('ping', () => this.adapter.ping());
    return { reachable: true };
  }

  public async listContainers(
    options: ListContainersOptions = {},
  ): Promise<ContainerListResult> {
    const statusFilter: ContainerStatusFilter = options.status ?? 'all';
    const nameFilter = options.nameFilter?.trim().toLowerCase() ?? '';
    const limit = Math.min(
      MAX_CONTAINER_LIMIT,
      Math.max(1, Math.trunc(options.limit ?? DEFAULT_CONTAINER_LIMIT)),
    );
    const offset = Math.min(
      MAX_CONTAINER_OFFSET,
      Math.max(0, Math.trunc(options.offset ?? 0)),
    );

    const rawContainers = await this.runOperation('list containers', () =>
      this.adapter.listContainers({ all: statusFilter !== 'running' }),
    );

    const normalized: ContainerSummary[] = rawContainers.map((container) => {
      const primaryName = normalizeContainerName(container.Names?.[0]);
      const id = container.Id ?? '';
      return {
        id,
        shortId: id.slice(0, 12),
        name: primaryName,
        image: container.Image ?? 'unknown',
        state: container.State ?? 'unknown',
        status: container.Status ?? 'unknown',
        createdAt: normalizeTimestamp(container.Created),
        ports: (container.Ports ?? []).map((port) => ({
          privatePort: port.PrivatePort,
          publicPort: port.PublicPort ?? null,
          type: port.Type ?? 'tcp',
        })),
      };
    });

    const filtered = normalized.filter((container) => {
      if (
        statusFilter !== 'all' &&
        container.state.toLowerCase() !== statusFilter
      ) {
        return false;
      }
      if (
        nameFilter.length > 0 &&
        !container.name.toLowerCase().includes(nameFilter)
      ) {
        return false;
      }
      return true;
    });

    const page = filtered.slice(offset, offset + limit);

    return {
      containers: page,
      pagination: {
        total: filtered.length,
        limit,
        offset,
        returned: page.length,
        hasMore: offset + page.length < filtered.length,
      },
      timestamp: this.timestampIso(),
    };
  }

  public async inspectContainer(rawId: string): Promise<ContainerInspection> {
    const containerId = validateContainerId(rawId);
    const info = await this.runOperation('inspect container', () =>
      this.adapter.inspectContainer(containerId),
    );

    const id = info.Id ?? containerId;
    const ports: Record<string, Array<{ hostPort: string }>> = {};
    const rawPorts = info.NetworkSettings?.Ports ?? {};
    for (const [portKey, bindings] of Object.entries(rawPorts)) {
      ports[portKey] = Array.isArray(bindings)
        ? bindings.map((binding) => ({ hostPort: binding.HostPort ?? '' }))
        : [];
    }

    const networks: ContainerInspection['network']['networks'] = {};
    const rawNetworks = info.NetworkSettings?.Networks ?? {};
    for (const [netName, netInfo] of Object.entries(rawNetworks)) {
      networks[netName] = {
        ipAddress: nonEmptyOrNull(netInfo.IPAddress),
        gateway: nonEmptyOrNull(netInfo.Gateway),
        aliases: Array.isArray(netInfo.Aliases) ? [...netInfo.Aliases] : [],
      };
    }

    const mounts: ContainerMountSummary[] = (info.Mounts ?? []).map((mount) => ({
      type: nonEmptyOrNull(mount.Type),
      destination: mount.Destination ?? 'unknown',
      readOnly: mount.RW === false,
    }));

    return {
      id,
      shortId: id.slice(0, 12),
      name: normalizeContainerName(info.Name),
      image: info.Config?.Image ?? info.Image ?? 'unknown',
      createdAt: normalizeTimestamp(info.Created),
      platform: nonEmptyOrNull(info.Platform),
      state: {
        status: nonEmptyOrNull(info.State?.Status),
        running: Boolean(info.State?.Running),
        paused: Boolean(info.State?.Paused),
        restarting: Boolean(info.State?.Restarting),
        oomKilled: Boolean(info.State?.OOMKilled),
        exitCode: finiteOrNull(info.State?.ExitCode),
        startedAt: normalizeTimestamp(info.State?.StartedAt),
        finishedAt: normalizeTimestamp(info.State?.FinishedAt),
        restartCount: finiteNonNegativeOrNull(info.RestartCount) ?? 0,
        healthStatus: nonEmptyOrNull(info.State?.Health?.Status),
      },
      config: {
        hostname: nonEmptyOrNull(info.Config?.Hostname),
        user: nonEmptyOrNull(info.Config?.User),
        tty: Boolean(info.Config?.Tty),
        restartPolicy: {
          name: nonEmptyOrNull(info.HostConfig?.RestartPolicy?.Name),
          maximumRetryCount: finiteNonNegativeOrNull(
            info.HostConfig?.RestartPolicy?.MaximumRetryCount,
          ),
        },
        labels: redactLabels(info.Config?.Labels),
        envRedacted: true,
        sensitiveFieldsOmitted: [
          'env',
          'cmd',
          'entrypoint',
          'args',
          'mountSources',
        ],
      },
      network: {
        networkMode: nonEmptyOrNull(info.HostConfig?.NetworkMode),
        ports,
        networks,
      },
      resources: {
        memoryLimitBytes: finitePositiveOrNull(info.HostConfig?.Memory),
        memoryReservationBytes: finitePositiveOrNull(
          info.HostConfig?.MemoryReservation,
        ),
        cpuQuota: finitePositiveOrNull(info.HostConfig?.CpuQuota),
        cpuPeriod: finitePositiveOrNull(info.HostConfig?.CpuPeriod),
        cpuShares: finitePositiveOrNull(info.HostConfig?.CpuShares),
        nanoCpus: finitePositiveOrNull(info.HostConfig?.NanoCpus),
        pidsLimit: finitePositiveOrNull(info.HostConfig?.PidsLimit),
      },
      mounts,
      timestamp: this.timestampIso(),
    };
  }

  public async getContainerLogs(
    rawId: string,
    options: GetContainerLogsOptions = {},
  ): Promise<ContainerLogsResult> {
    const containerId = validateContainerId(rawId);
    const stream: LogStreamFilter = options.stream ?? 'both';
    const tail = Math.min(
      MAX_LOG_TAIL,
      Math.max(1, Math.trunc(options.tail ?? DEFAULT_LOG_TAIL)),
    );
    const timestamps = options.timestamps ?? true;
    const maxBytes = Math.min(
      MAX_LOG_MAX_BYTES,
      Math.max(
        MIN_LOG_MAX_BYTES,
        Math.trunc(options.maxBytes ?? DEFAULT_LOG_MAX_BYTES),
      ),
    );

    const inspectInfo = await this.runOperation('inspect container tty', () =>
      this.adapter.inspectContainer(containerId),
    );
    const tty = Boolean(inspectInfo.Config?.Tty);

    const since =
      options.sinceSeconds !== undefined
        ? Math.max(0, Math.trunc(options.sinceSeconds))
        : undefined;

    const rawBuffer = await this.runOperation('get container logs', () =>
      this.adapter.getContainerLogs(containerId, {
        stdout: stream === 'both' || stream === 'stdout',
        stderr: stream === 'both' || stream === 'stderr',
        tail,
        timestamps,
        ...(since !== undefined ? { since } : {}),
      }),
    );

    const parsed = parseDockerLogs(rawBuffer, {
      tty,
      requestedStream: stream,
      timestamps,
      maxBytes,
    });

    return {
      containerId: inspectInfo.Id ?? containerId,
      stream,
      timestamps,
      tail,
      maxBytes,
      bytesReturned: parsed.bytesReturned,
      truncated: parsed.truncated,
      lineCount: parsed.entries.length,
      entries: parsed.entries,
      timestamp: this.timestampIso(),
    };
  }

  public async getContainerStats(rawId: string): Promise<ContainerStatsResult> {
    const containerId = validateContainerId(rawId);
    const stats = await this.runOperation('get container stats', () =>
      this.adapter.getContainerStats(containerId),
    );

    const cpuTotal = finiteNonNegativeOrNull(
      stats.cpu_stats?.cpu_usage?.total_usage,
    );
    const preCpuTotal = finiteNonNegativeOrNull(
      stats.precpu_stats?.cpu_usage?.total_usage,
    );
    const systemTotal = finiteNonNegativeOrNull(
      stats.cpu_stats?.system_cpu_usage,
    );
    const preSystemTotal = finiteNonNegativeOrNull(
      stats.precpu_stats?.system_cpu_usage,
    );
    const onlineCpus =
      finitePositiveOrNull(stats.cpu_stats?.online_cpus) ??
      finitePositiveOrNull(stats.cpu_stats?.cpu_usage?.percpu_usage?.length);

    const containerDelta =
      cpuTotal !== null && preCpuTotal !== null && cpuTotal >= preCpuTotal
        ? cpuTotal - preCpuTotal
        : null;
    const systemDelta =
      systemTotal !== null &&
      preSystemTotal !== null &&
      systemTotal >= preSystemTotal
        ? systemTotal - preSystemTotal
        : null;

    const cpuPercent =
      containerDelta !== null &&
      systemDelta !== null &&
      systemDelta > 0 &&
      onlineCpus !== null
        ? round2((containerDelta / systemDelta) * onlineCpus * 100)
        : null;

    const rawMemUsage = finiteNonNegativeOrNull(stats.memory_stats?.usage);
    const memLimit = finitePositiveOrNull(stats.memory_stats?.limit);
    const memStatsRecord = stats.memory_stats?.stats as
      | Record<string, unknown>
      | undefined;
    const cacheBytes =
      finiteNonNegativeOrNull(memStatsRecord?.['total_inactive_file']) ??
      finiteNonNegativeOrNull(memStatsRecord?.['inactive_file']) ??
      finiteNonNegativeOrNull(memStatsRecord?.['cache']);
    const adjustedMemUsage =
      rawMemUsage !== null
        ? cacheBytes !== null && cacheBytes <= rawMemUsage
          ? rawMemUsage - cacheBytes
          : rawMemUsage
        : null;
    const memPercent =
      adjustedMemUsage !== null && memLimit !== null && memLimit > 0
        ? round2(Math.min(100, Math.max(0, (adjustedMemUsage / memLimit) * 100)))
        : null;

    const interfaces: Record<string, { rxBytes: number; txBytes: number }> = {};
    let totalRx = 0;
    let totalTx = 0;
    for (const [iface, net] of Object.entries(stats.networks ?? {})) {
      const rx = finiteNonNegativeOrNull(net.rx_bytes) ?? 0;
      const tx = finiteNonNegativeOrNull(net.tx_bytes) ?? 0;
      interfaces[iface] = { rxBytes: rx, txBytes: tx };
      totalRx += rx;
      totalTx += tx;
    }

    let blkRead = 0;
    let blkWrite = 0;
    for (const entry of stats.blkio_stats?.io_service_bytes_recursive ?? []) {
      const value = finiteNonNegativeOrNull(entry.value) ?? 0;
      const op = typeof entry.op === 'string' ? entry.op.toLowerCase() : '';
      if (op === 'read') {
        blkRead += value;
      } else if (op === 'write') {
        blkWrite += value;
      }
    }

    return {
      containerId: stats.id ?? containerId,
      cpu: {
        usagePercent: cpuPercent,
        onlineCpus,
        containerDelta,
        systemDelta,
      },
      memory: {
        usageBytes: adjustedMemUsage,
        limitBytes: memLimit,
        cacheBytes,
        usagePercent: memPercent,
      },
      network: {
        rxBytes: totalRx,
        txBytes: totalTx,
        interfaces,
      },
      blockIo: {
        readBytes: blkRead,
        writeBytes: blkWrite,
      },
      pids: {
        current: finiteNonNegativeOrNull(stats.pids_stats?.current),
        limit: finitePositiveOrNull(stats.pids_stats?.limit),
      },
      readAt: normalizeTimestamp(stats.read),
      timestamp: this.timestampIso(),
    };
  }
}
