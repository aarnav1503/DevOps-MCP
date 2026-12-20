/**
 * Exact TypeScript types mirroring the backend REST API contract:
 *   GET /api/v1/dashboard/overview (src/api/routes/dashboard.routes.ts)
 */

export interface ResourceThresholdConfig {
  warning: number;
  critical: number;
}

/**
 * UI-level default thresholds (the backend does not define static CPU/RAM/disk
 * alert thresholds). Kept centralized so they can be made user-configurable later.
 */
export const DEFAULT_RESOURCE_THRESHOLDS: ResourceThresholdConfig = {
  warning: 70,
  critical: 90,
};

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

export interface SystemMetricsSnapshot {
  partial: boolean;
  cpu: CpuInfo | null;
  memory: MemoryInfo | null;
  disk: DiskInfo | null;
  system: SystemInfo | null;
  errors: Record<string, string>;
  timestamp: string;
}

export interface ContainerSummary {
  id: string;
  shortId: string;
  name: string;
  image: string;
  state: string;
  status: string;
  createdAt: string | null;
  ports: Array<{
    privatePort: number;
    publicPort: number | null;
    type: string;
  }>;
}

export interface DashboardDockerSection {
  counts: {
    total: number;
    running: number;
    exited: number;
    paused: number;
    other: number;
  };
  containers: ContainerSummary[];
}

export type ServiceHealthState = "healthy" | "degraded" | "unhealthy" | "unknown";

export interface ServiceHealthSummary {
  total: number;
  enabled: number;
  disabled: number;
  healthy: number;
  degraded: number;
  unhealthy: number;
  unknown: number;
  overallState: ServiceHealthState;
  recentFailures: Array<{
    service: string;
    urlAlias: string;
    state: "unhealthy";
    statusCode: number | null;
    responseTimeMs: number;
    failureReason: string;
    message: string;
    consecutiveFailures: number;
    checkedAt: string;
  }>;
  timestamp: string;
}

export interface MonitoredServiceListing {
  name: string;
  urlAlias: string;
  enabled: boolean;
  expectedStatuses: number[];
  timeoutMs: number;
  degradedThresholdMs: number;
  latestState: ServiceHealthState;
  lastCheckedAt: string | null;
  lastStatusCode: number | null;
  lastResponseTimeMs: number | null;
  consecutiveFailures: number;
}

export interface DashboardHealthSection {
  summary: ServiceHealthSummary;
  services: MonitoredServiceListing[];
}

export type LogSeverity = "DEBUG" | "INFO" | "WARN" | "ERROR" | "FATAL";

export interface NormalizedLogEntry {
  source: string;
  sourceType: "docker" | "file" | "custom";
  stream: "stdout" | "stderr" | "file";
  severity: LogSeverity;
  timestamp: string | null;
  message: string;
  fingerprint: string;
}

export interface DashboardLogsSection {
  recentErrors: {
    errors: NormalizedLogEntry[];
    totalErrorCount: number;
    sourcesQueried: string[];
    sourceWarnings: string[];
    timestamp: string;
  };
  summary: {
    totalEntries: number;
    countsBySeverity: Record<LogSeverity, number>;
    sourceWarnings: string[];
    timestamp: string;
  };
}

export interface RepositorySummary {
  name: string;
  fullName: string;
  owner: string;
  visibility: string;
  private: boolean;
  defaultBranch: string;
  description: string | null;
  language: string | null;
  url: string;
  updatedAt: string | null;
}

export interface WorkflowRunSummary {
  id: number;
  name: string;
  headBranch: string | null;
  headSha: string | null;
  event: string | null;
  status: string | null;
  conclusion: string | null;
  runNumber: number | null;
  attempt: number | null;
  url: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface DashboardGitHubSection {
  repositories: RepositorySummary[];
  workflows: Array<{
    repository: string;
    totalCount: number;
    runs: WorkflowRunSummary[];
  }>;
}

export type OverallInfrastructureStatus = "healthy" | "degraded" | "unhealthy";

export interface DashboardOverview {
  partial: boolean;
  overallStatus: OverallInfrastructureStatus;
  system: SystemMetricsSnapshot | null;
  docker: DashboardDockerSection | null;
  health: DashboardHealthSection | null;
  logs: DashboardLogsSection | null;
  github: DashboardGitHubSection | null;
  errors: Record<string, string>;
  timestamp: string;
}

export interface HistoricalMetricPoint {
  timestamp: string;
  value: number;
}
