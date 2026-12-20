/**
 * Exact TypeScript types mirroring the verified backend Logs REST API:
 *   GET /api/v1/logs/search
 *   GET /api/v1/logs/summary
 *   GET /api/v1/logs/errors
 */

export const LOG_SEVERITIES = ["FATAL", "ERROR", "WARN", "INFO", "DEBUG"] as const;

export type LogSeverity = (typeof LOG_SEVERITIES)[number];
export type LogSourceType = "docker" | "file" | "custom";
export type LogStream = "stdout" | "stderr" | "file";

export interface NormalizedLogEntry {
  source: string;
  sourceType: LogSourceType;
  stream: LogStream;
  severity: LogSeverity;
  timestamp: string | null;
  message: string;
  fingerprint: string;
}

export interface SearchLogsResult {
  entries: NormalizedLogEntry[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    returned: number;
    hasMore: boolean;
  };
  truncated: boolean;
  bytesReturned: number;
  maxBytes: number;
  sourcesQueried: string[];
  sourceWarnings: string[];
  timestamp: string;
}

export interface GroupedError {
  fingerprint: string;
  severity: "ERROR" | "FATAL";
  sampleMessage: string;
  count: number;
  sources: string[];
  firstSeen: string | null;
  lastSeen: string | null;
}

export interface ErrorSpikeFinding {
  windowStart: string;
  windowEnd: string;
  bucketMinutes: number;
  errorCount: number;
  baselineAverage: number;
  ratio: number;
  topSources: string[];
}

export interface CorrelatedEventCluster {
  startTime: string;
  endTime: string;
  eventCount: number;
  errorCount: number;
  sources: string[];
  severities: LogSeverity[];
  sampleMessages: string[];
}

export interface LogSummaryResult {
  totalEntries: number;
  countsBySeverity: Record<LogSeverity, number>;
  topErrors: GroupedError[];
  sourceDistribution: Array<{
    source: string;
    sourceType: LogSourceType;
    count: number;
    errorCount: number;
  }>;
  spikeFindings: ErrorSpikeFinding[];
  sourcesQueried: string[];
  sourceWarnings: string[];
  timestamp: string;
}

export interface RecentErrorsResult {
  errors: NormalizedLogEntry[];
  groupedErrors: GroupedError[];
  totalErrorCount: number;
  spikeFindings: ErrorSpikeFinding[];
  correlatedEvents: CorrelatedEventCluster[];
  sourcesQueried: string[];
  sourceWarnings: string[];
  timestamp: string;
}

export type LogTimePreset = "all" | "15m" | "1h" | "24h" | "custom";

export interface LogTimeRange {
  preset: LogTimePreset;
  customSince: string;
  customUntil: string;
}

export const LOG_PAGE_SIZE_OPTIONS = [25, 50, 100, 200] as const;
export type LogPageSize = (typeof LOG_PAGE_SIZE_OPTIONS)[number];
