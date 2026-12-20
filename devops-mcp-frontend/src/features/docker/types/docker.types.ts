/**
 * Exact TypeScript types mirroring the verified backend Docker REST API:
 *   GET /api/v1/docker/containers
 *   GET /api/v1/docker/containers/:id
 *   GET /api/v1/docker/containers/:id/stats
 *   GET /api/v1/docker/containers/:id/logs
 */

export type ContainerStateFilter = "all" | "running" | "exited" | "paused" | "other";
export type ContainerSortField = "name" | "state" | "image" | "createdAt";
export type SortDirection = "asc" | "desc";
export type LogStreamFilter = "both" | "stdout" | "stderr";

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
  stream: "stdout" | "stderr";
  timestamp: string | null;
  message: string;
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

export type DockerEngineState = "checking" | "connected" | "unavailable" | "error";

export interface DockerContainerCounts {
  total: number;
  running: number;
  exited: number;
  paused: number;
  other: number;
}
