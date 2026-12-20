import { open, readdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { Logger } from 'pino';
import { AppError } from '../utils/errors.js';
import type { DockerService } from './docker.service.js';

export const DEFAULT_LOG_MAX_FILE_BYTES = 1_048_576;
export const DEFAULT_LOG_TIMEOUT_MS = 10_000;
export const DEFAULT_SEARCH_LIMIT = 50;
export const MAX_SEARCH_LIMIT = 200;
export const MAX_SEARCH_OFFSET = 10_000;
export const DEFAULT_OUTPUT_MAX_BYTES = 32_768;
export const MIN_OUTPUT_MAX_BYTES = 1_024;
export const MAX_OUTPUT_MAX_BYTES = 131_072;
export const DEFAULT_ERROR_LIMIT = 25;
export const MAX_ERROR_LIMIT = 100;
export const DEFAULT_GROUP_LIMIT = 10;
export const MAX_GROUP_LIMIT = 50;
const MAX_FILES_PER_DIR = 20;
const MAX_DOCKER_CONTAINERS = 10;
const DEFAULT_DOCKER_TAIL = 200;
const ALLOWED_LOG_EXTENSIONS = new Set(['.log', '.txt', '.json', '.ndjson']);

export const LOG_SEVERITIES = [
  'DEBUG',
  'INFO',
  'WARN',
  'ERROR',
  'FATAL',
] as const;

export type LogSeverity = (typeof LOG_SEVERITIES)[number];

export type LogSourceType = 'docker' | 'file' | 'custom';

export interface NormalizedLogEntry {
  source: string;
  sourceType: LogSourceType;
  stream: 'stdout' | 'stderr' | 'file';
  severity: LogSeverity;
  timestamp: string | null;
  message: string;
  fingerprint: string;
}

export interface LogSourceReadOptions {
  sinceMs?: number | undefined;
  tailPerSource?: number | undefined;
  maxBytesPerFile?: number | undefined;
}

export interface LogSourceReadResult {
  sourcesQueried: string[];
  entries: NormalizedLogEntry[];
  warnings: string[];
}

/**
 * Modular interface allowing additional log backends (journald, Loki, etc.)
 * to plug into LogsService cleanly without changing tool handlers.
 */
export interface LogSourceAdapter {
  readonly id: string;
  readonly type: LogSourceType;
  read(options: LogSourceReadOptions): Promise<LogSourceReadResult>;
}

export interface GroupedError {
  fingerprint: string;
  severity: 'ERROR' | 'FATAL';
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

export interface SearchLogsOptions {
  query?: string | undefined;
  severity?: LogSeverity | LogSeverity[] | undefined;
  source?: string | undefined;
  since?: string | undefined;
  until?: string | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
  maxBytes?: number | undefined;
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

export interface GetRecentErrorsOptions {
  source?: string | undefined;
  since?: string | undefined;
  until?: string | undefined;
  limit?: number | undefined;
  groupLimit?: number | undefined;
  bucketMinutes?: number | undefined;
  correlationWindowSeconds?: number | undefined;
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

export interface GetLogSummaryOptions {
  source?: string | undefined;
  since?: string | undefined;
  until?: string | undefined;
  topErrorsLimit?: number | undefined;
  bucketMinutes?: number | undefined;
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

export interface LogsServiceOptions {
  dockerService?: DockerService | undefined;
  includeDocker?: boolean | undefined;
  allowedDirs?: string[] | undefined;
  allowedFiles?: string[] | undefined;
  maxFileBytes?: number | undefined;
  timeoutMs?: number | undefined;
  extraSources?: LogSourceAdapter[] | undefined;
  logger?: Logger | undefined;
  now?: (() => number) | undefined;
}

const SECRET_PATTERNS: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  {
    pattern:
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replacement: '[REDACTED_PRIVATE_KEY]',
  },
  {
    pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g,
    replacement: '[REDACTED_PRIVATE_KEY]',
  },
  {
    pattern: /(https?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi,
    replacement: '$1[REDACTED]@',
  },
  {
    pattern: /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi,
    replacement: '$1 [REDACTED]',
  },
  {
    pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
    replacement: '[REDACTED_TOKEN]',
  },
  {
    pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
    replacement: '[REDACTED_TOKEN]',
  },
  {
    pattern: /\bAKIA[0-9A-Z]{16}\b/g,
    replacement: '[REDACTED_KEY]',
  },
  {
    pattern: /\bsk-[A-Za-z0-9_-]{16,}\b/g,
    replacement: '[REDACTED_KEY]',
  },
  {
    pattern:
      /("(?:password|passwd|secret|token|api[-_]?key|client[-_]?secret|access[-_]?token|refresh[-_]?token|private[-_]?key)"\s*:\s*)"[^"]*"/gi,
    replacement: '$1"[REDACTED]"',
  },
  {
    pattern:
      /(\b(?:password|passwd|secret|token|api[-_]?key|apikey|client[-_]?secret|access[-_]?token|refresh[-_]?token|private[-_]?key)\s*[=:]\s*)([^\s,;'"&]+)/gi,
    replacement: '$1[REDACTED]',
  },
];

const SEVERITY_ORDER: Record<LogSeverity, number> = {
  DEBUG: 10,
  INFO: 20,
  WARN: 30,
  ERROR: 40,
  FATAL: 50,
};

const PLAIN_TIMESTAMP_PREFIX =
  /^\[?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\]?\s*(.*)$/;

export function redactLogMessage(message: string): string {
  let result = message;
  for (const rule of SECRET_PATTERNS) {
    result = result.replace(rule.pattern, rule.replacement);
  }
  return result;
}

export function normalizeLogTimestamp(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    // Treat numbers smaller than 1e12 as Unix epoch seconds, otherwise ms.
    const ms = raw < 1_000_000_000_000 ? raw * 1000 : raw;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return null;
    }
    const candidate = /^\d{4}-\d{2}-\d{2} /.test(trimmed)
      ? trimmed.replace(' ', 'T')
      : trimmed;
    const parsedMs = Date.parse(candidate);
    if (Number.isNaN(parsedMs)) {
      return null;
    }
    return new Date(parsedMs).toISOString();
  }
  return null;
}

export function classifyLogSeverity(
  message: string,
  levelHint?: unknown,
  stream?: 'stdout' | 'stderr' | 'file',
): LogSeverity {
  if (typeof levelHint === 'number' && Number.isFinite(levelHint)) {
    if (levelHint >= 60) return 'FATAL';
    if (levelHint >= 50) return 'ERROR';
    if (levelHint >= 40) return 'WARN';
    if (levelHint >= 30) return 'INFO';
    return 'DEBUG';
  }

  if (typeof levelHint === 'string') {
    const normalized = levelHint.trim().toLowerCase();
    if (
      normalized === 'fatal' ||
      normalized === 'panic' ||
      normalized === 'emerg' ||
      normalized === 'crit' ||
      normalized === 'critical'
    ) {
      return 'FATAL';
    }
    if (normalized === 'error' || normalized === 'err') {
      return 'ERROR';
    }
    if (normalized === 'warn' || normalized === 'warning') {
      return 'WARN';
    }
    if (
      normalized === 'debug' ||
      normalized === 'trace' ||
      normalized === 'verbose'
    ) {
      return 'DEBUG';
    }
    if (normalized === 'info' || normalized === 'notice') {
      return 'INFO';
    }
  }

  if (/\b(?:FATAL|PANIC|CRITICAL|CRIT|EMERG)\b/i.test(message)) {
    return 'FATAL';
  }
  if (
    /\b(?:ERROR|ERR|EXCEPTION|UNHANDLED|TRACEBACK)\b/i.test(message) ||
    /\b(?:ECONNREFUSED|ETIMEDOUT|ENOTFOUND|OOMKILLED)\b/i.test(message)
  ) {
    return 'ERROR';
  }
  if (/\b(?:WARN|WARNING)\b/i.test(message)) {
    return 'WARN';
  }
  if (/\b(?:DEBUG|TRACE|VERBOSE)\b/i.test(message)) {
    return 'DEBUG';
  }
  if (stream === 'stderr') {
    return 'WARN';
  }
  return 'INFO';
}

export function computeErrorFingerprint(message: string): string {
  return message
    .toLowerCase()
    .replace(
      /\b\d{4}-\d{2}-\d{2}[t ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:z|[+-]\d{2}:?\d{2})?\b/g,
      '<ts>',
    )
    .replace(
      /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/g,
      '<uuid>',
    )
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '<ip>')
    .replace(/\b0x[0-9a-f]+\b/g, '<hex>')
    .replace(/\b[0-9a-f]{12,}\b/g, '<hex>')
    .replace(/\b\d+(?:\.\d+)?(?:ms|us|ns|s|m|h)\b/g, '<duration>')
    .replace(/\b\d{2,}\b/g, '<num>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

/**
 * Parse a single raw log line (structured JSON/Pino or plain text) into a
 * normalized, secret-redacted log entry.
 */
export function parseRawLogLine(
  rawLine: string,
  meta: {
    source: string;
    sourceType: LogSourceType;
    stream: 'stdout' | 'stderr' | 'file';
    timestampHint?: string | null;
  },
): NormalizedLogEntry | null {
  const trimmed = rawLine.trim();
  if (trimmed.length === 0) {
    return null;
  }

  let timestamp = meta.timestampHint ?? null;
  let severity: LogSeverity | undefined;
  let message = trimmed;

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (parsed !== null && typeof parsed === 'object') {
        const tsCandidate =
          parsed['time'] ?? parsed['timestamp'] ?? parsed['ts'];
        const normalizedTs = normalizeLogTimestamp(tsCandidate);
        if (normalizedTs !== null) {
          timestamp = normalizedTs;
        }
        const levelHint = parsed['level'] ?? parsed['severity'];
        const msgCandidate = parsed['msg'] ?? parsed['message'];
        if (typeof msgCandidate === 'string' && msgCandidate.trim().length > 0) {
          message = msgCandidate;
        }
        severity = classifyLogSeverity(message, levelHint, meta.stream);
      }
    } catch {
      // Non-JSON line that happened to start/end with braces; parse as plain text.
    }
  }

  if (severity === undefined) {
    const tsMatch = PLAIN_TIMESTAMP_PREFIX.exec(message);
    if (tsMatch !== null) {
      const normalized = normalizeLogTimestamp(tsMatch[1]);
      if (normalized !== null) {
        timestamp = timestamp ?? normalized;
        message = (tsMatch[2] ?? '').trim() || message;
      }
    }
    severity = classifyLogSeverity(message, undefined, meta.stream);
  }

  const redactedMessage = redactLogMessage(message);

  return {
    source: meta.source,
    sourceType: meta.sourceType,
    stream: meta.stream,
    severity,
    timestamp,
    message: redactedMessage,
    fingerprint: computeErrorFingerprint(redactedMessage),
  };
}

function isPathInsideDir(realDir: string, realFile: string): boolean {
  const relative = path.relative(realDir, realFile);
  return (
    relative.length > 0 &&
    !relative.startsWith('..') &&
    !path.isAbsolute(relative)
  );
}

function hasUnsafePathChars(value: string): boolean {
  return value.includes('\0') || value.trim().length === 0;
}

export async function readFileTail(
  filePath: string,
  maxBytes: number,
): Promise<string> {
  const fileStat = await stat(filePath);
  if (!fileStat.isFile()) {
    throw new AppError({
      code: 'INVALID_INPUT',
      message: 'Configured log source is not a regular file.',
      expose: true,
    });
  }

  if (fileStat.size === 0) {
    return '';
  }

  const startOffset = Math.max(0, fileStat.size - maxBytes);
  const length = fileStat.size - startOffset;
  const buffer = Buffer.alloc(length);

  const handle = await open(filePath, 'r');
  try {
    await handle.read(buffer, 0, length, startOffset);
  } finally {
    await handle.close();
  }

  let content = buffer.toString('utf8');
  if (startOffset > 0) {
    // Drop the likely truncated partial first line when reading from file tail.
    const firstNewline = content.indexOf('\n');
    content = firstNewline >= 0 ? content.slice(firstNewline + 1) : '';
  }
  return content;
}

export function createFileLogSource(options: {
  allowedDirs?: string[] | undefined;
  allowedFiles?: string[] | undefined;
  maxFileBytes?: number | undefined;
  logger?: Logger | undefined;
}): LogSourceAdapter {
  const allowedDirs = options.allowedDirs ?? [];
  const allowedFiles = options.allowedFiles ?? [];
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_LOG_MAX_FILE_BYTES;

  return {
    id: 'file',
    type: 'file',
    async read(readOptions) {
      const entries: NormalizedLogEntry[] = [];
      const sourcesQueried: string[] = [];
      const warnings: string[] = [];
      const seenRealPaths = new Set<string>();
      const effectiveMaxBytes = Math.min(
        maxFileBytes,
        readOptions.maxBytesPerFile ?? maxFileBytes,
      );

      const candidates: Array<{ alias: string; resolvedPath: string }> = [];

      for (const rawFile of allowedFiles) {
        if (hasUnsafePathChars(rawFile)) {
          warnings.push('Skipped an invalid configured log file path.');
          continue;
        }
        try {
          const resolved = path.resolve(rawFile.trim());
          const real = await realpath(resolved);
          if (seenRealPaths.has(real)) {
            continue;
          }
          const info = await stat(real);
          if (!info.isFile()) {
            warnings.push('Skipped a configured log file that is not a regular file.');
            continue;
          }
          seenRealPaths.add(real);
          candidates.push({
            alias: `file:${path.basename(real)}`,
            resolvedPath: real,
          });
        } catch (error) {
          options.logger?.warn(
            { err: error, sourceType: 'file' },
            'Configured log file could not be accessed',
          );
          warnings.push('A configured log file is missing or unreadable.');
        }
      }

      for (const rawDir of allowedDirs) {
        if (hasUnsafePathChars(rawDir)) {
          warnings.push('Skipped an invalid configured log directory.');
          continue;
        }
        try {
          const resolvedDir = path.resolve(rawDir.trim());
          const realDir = await realpath(resolvedDir);
          const dirEntries = await readdir(realDir, { withFileTypes: true });
          let count = 0;

          for (const entry of dirEntries) {
            if (count >= MAX_FILES_PER_DIR) {
              warnings.push('Directory log file limit reached; remaining files skipped.');
              break;
            }
            if (!entry.isFile() && !entry.isSymbolicLink()) {
              continue;
            }
            const ext = path.extname(entry.name).toLowerCase();
            if (!ALLOWED_LOG_EXTENSIONS.has(ext)) {
              continue;
            }
            const candidatePath = path.join(realDir, entry.name);
            try {
              const realFile = await realpath(candidatePath);
              if (!isPathInsideDir(realDir, realFile)) {
                warnings.push('Blocked a symlink pointing outside an allowed log directory.');
                continue;
              }
              if (seenRealPaths.has(realFile)) {
                continue;
              }
              const info = await stat(realFile);
              if (!info.isFile()) {
                continue;
              }
              seenRealPaths.add(realFile);
              candidates.push({
                alias: `file:${path.basename(realFile)}`,
                resolvedPath: realFile,
              });
              count++;
            } catch {
              warnings.push('A log file inside a configured directory could not be read.');
            }
          }
        } catch (error) {
          options.logger?.warn(
            { err: error, sourceType: 'file' },
            'Configured log directory could not be accessed',
          );
          warnings.push('A configured log directory is missing or unreadable.');
        }
      }

      for (const candidate of candidates) {
        try {
          const content = await readFileTail(
            candidate.resolvedPath,
            effectiveMaxBytes,
          );
          sourcesQueried.push(candidate.alias);
          for (const line of content.split(/\r?\n/)) {
            const parsed = parseRawLogLine(line, {
              source: candidate.alias,
              sourceType: 'file',
              stream: 'file',
            });
            if (parsed !== null) {
              entries.push(parsed);
            }
          }
        } catch (error) {
          options.logger?.warn(
            { err: error, source: candidate.alias },
            'Failed to read configured log file',
          );
          warnings.push(`Failed to read log source "${candidate.alias}".`);
        }
      }

      return { sourcesQueried, entries, warnings };
    },
  };
}

export function createDockerLogSource(
  dockerService: DockerService,
  logger?: Logger,
): LogSourceAdapter {
  return {
    id: 'docker',
    type: 'docker',
    async read(readOptions) {
      const entries: NormalizedLogEntry[] = [];
      const sourcesQueried: string[] = [];
      const warnings: string[] = [];

      let containers: Array<{ id: string; name: string }>;
      try {
        const listResult = await dockerService.listContainers({
          status: 'all',
          limit: MAX_DOCKER_CONTAINERS,
          offset: 0,
        });
        containers = listResult.containers.map((container) => ({
          id: container.id,
          name: container.name,
        }));
      } catch (error) {
        logger?.warn(
          { err: error, sourceType: 'docker' },
          'Docker log source unavailable',
        );
        warnings.push('Docker container logs are currently unavailable.');
        return { sourcesQueried, entries, warnings };
      }

      const sinceSeconds =
        readOptions.sinceMs !== undefined
          ? Math.max(0, Math.floor(readOptions.sinceMs / 1000))
          : undefined;

      for (const container of containers) {
        const sourceName = `docker:${container.name}`;
        try {
          const logs = await dockerService.getContainerLogs(container.id, {
            stream: 'both',
            tail: readOptions.tailPerSource ?? DEFAULT_DOCKER_TAIL,
            timestamps: true,
            ...(sinceSeconds !== undefined ? { sinceSeconds } : {}),
          });
          sourcesQueried.push(sourceName);
          for (const rawEntry of logs.entries) {
            const parsed = parseRawLogLine(rawEntry.message, {
              source: sourceName,
              sourceType: 'docker',
              stream: rawEntry.stream,
              timestampHint: rawEntry.timestamp,
            });
            if (parsed !== null) {
              entries.push(parsed);
            }
          }
        } catch (error) {
          logger?.warn(
            { err: error, source: sourceName },
            'Failed to retrieve logs for container',
          );
          warnings.push(`Failed to read logs for "${sourceName}".`);
        }
      }

      return { sourcesQueried, entries, warnings };
    },
  };
}

export function groupRepeatedErrors(
  entries: ReadonlyArray<NormalizedLogEntry>,
  limit = DEFAULT_GROUP_LIMIT,
): GroupedError[] {
  const groups = new Map<
    string,
    {
      fingerprint: string;
      severity: 'ERROR' | 'FATAL';
      sampleMessage: string;
      count: number;
      sources: Set<string>;
      firstSeenMs: number | null;
      lastSeenMs: number | null;
    }
  >();

  for (const entry of entries) {
    if (entry.severity !== 'ERROR' && entry.severity !== 'FATAL') {
      continue;
    }
    const existing = groups.get(entry.fingerprint);
    const entryMs =
      entry.timestamp !== null ? Date.parse(entry.timestamp) : Number.NaN;
    const validMs = Number.isNaN(entryMs) ? null : entryMs;

    if (existing === undefined) {
      groups.set(entry.fingerprint, {
        fingerprint: entry.fingerprint,
        severity: entry.severity,
        sampleMessage: entry.message,
        count: 1,
        sources: new Set([entry.source]),
        firstSeenMs: validMs,
        lastSeenMs: validMs,
      });
    } else {
      existing.count++;
      existing.sources.add(entry.source);
      if (entry.severity === 'FATAL') {
        existing.severity = 'FATAL';
      }
      if (validMs !== null) {
        existing.firstSeenMs =
          existing.firstSeenMs === null
            ? validMs
            : Math.min(existing.firstSeenMs, validMs);
        existing.lastSeenMs =
          existing.lastSeenMs === null
            ? validMs
            : Math.max(existing.lastSeenMs, validMs);
      }
    }
  }

  return [...groups.values()]
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return (b.lastSeenMs ?? 0) - (a.lastSeenMs ?? 0);
    })
    .slice(0, limit)
    .map((group) => ({
      fingerprint: group.fingerprint,
      severity: group.severity,
      sampleMessage: group.sampleMessage,
      count: group.count,
      sources: [...group.sources].sort(),
      firstSeen:
        group.firstSeenMs !== null
          ? new Date(group.firstSeenMs).toISOString()
          : null,
      lastSeen:
        group.lastSeenMs !== null
          ? new Date(group.lastSeenMs).toISOString()
          : null,
    }));
}

export function detectErrorSpikes(
  entries: ReadonlyArray<NormalizedLogEntry>,
  bucketMinutes = 5,
): ErrorSpikeFinding[] {
  const bucketMs = Math.max(1, Math.trunc(bucketMinutes)) * 60_000;
  const buckets = new Map<
    number,
    { count: number; sources: Map<string, number> }
  >();

  for (const entry of entries) {
    if (entry.severity !== 'ERROR' && entry.severity !== 'FATAL') {
      continue;
    }
    if (entry.timestamp === null) {
      continue;
    }
    const ms = Date.parse(entry.timestamp);
    if (Number.isNaN(ms)) {
      continue;
    }
    const key = Math.floor(ms / bucketMs) * bucketMs;
    const bucket = buckets.get(key) ?? { count: 0, sources: new Map() };
    bucket.count++;
    bucket.sources.set(entry.source, (bucket.sources.get(entry.source) ?? 0) + 1);
    buckets.set(key, bucket);
  }

  if (buckets.size < 2) {
    return [];
  }

  const findings: ErrorSpikeFinding[] = [];
  const entriesList = [...buckets.entries()].sort((a, b) => a[0] - b[0]);

  for (const [windowStartMs, bucket] of entriesList) {
    const otherCounts = entriesList
      .filter(([key]) => key !== windowStartMs)
      .map(([, other]) => other.count);
    const baselineAvg =
      otherCounts.reduce((sum, count) => sum + count, 0) / otherCounts.length;

    const effectiveBaseline = Math.max(baselineAvg, 1);
    const ratio = Math.round((bucket.count / effectiveBaseline) * 100) / 100;

    if (bucket.count >= 3 && ratio >= 3) {
      const topSources = [...bucket.sources.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([source]) => source);

      findings.push({
        windowStart: new Date(windowStartMs).toISOString(),
        windowEnd: new Date(windowStartMs + bucketMs).toISOString(),
        bucketMinutes: Math.max(1, Math.trunc(bucketMinutes)),
        errorCount: bucket.count,
        baselineAverage: Math.round(baselineAvg * 100) / 100,
        ratio,
        topSources,
      });
    }
  }

  return findings.sort((a, b) => b.errorCount - a.errorCount).slice(0, 10);
}

export function correlateEvents(
  entries: ReadonlyArray<NormalizedLogEntry>,
  windowSeconds = 60,
): CorrelatedEventCluster[] {
  const windowMs = Math.max(1, Math.trunc(windowSeconds)) * 1000;
  const timestamped = entries
    .map((entry) => ({
      entry,
      ms: entry.timestamp !== null ? Date.parse(entry.timestamp) : Number.NaN,
    }))
    .filter((item) => !Number.isNaN(item.ms))
    .sort((a, b) => a.ms - b.ms);

  if (timestamped.length === 0) {
    return [];
  }

  const clusters: CorrelatedEventCluster[] = [];
  let current: Array<{ entry: NormalizedLogEntry; ms: number }> = [];

  const flush = (): void => {
    if (current.length === 0) return;
    const errorCount = current.filter(
      (item) =>
        item.entry.severity === 'ERROR' || item.entry.severity === 'FATAL',
    ).length;
    if (errorCount > 0) {
      const first = current[0]!;
      const last = current[current.length - 1]!;
      const severities = [
        ...new Set(current.map((item) => item.entry.severity)),
      ].sort((a, b) => SEVERITY_ORDER[b] - SEVERITY_ORDER[a]);
      clusters.push({
        startTime: new Date(first.ms).toISOString(),
        endTime: new Date(last.ms).toISOString(),
        eventCount: current.length,
        errorCount,
        sources: [...new Set(current.map((item) => item.entry.source))].sort(),
        severities,
        sampleMessages: current
          .filter(
            (item) =>
              item.entry.severity === 'ERROR' ||
              item.entry.severity === 'FATAL',
          )
          .slice(0, 3)
          .map((item) => item.entry.message),
      });
    }
    current = [];
  };

  for (const item of timestamped) {
    const prev = current[current.length - 1];
    if (prev !== undefined && item.ms - prev.ms > windowMs) {
      flush();
    }
    current.push(item);
  }
  flush();

  return clusters
    .sort((a, b) => Date.parse(b.endTime) - Date.parse(a.endTime))
    .slice(0, 10);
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
          message: `Timed out reading log source "${label}" after ${timeoutMs}ms`,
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

function parseTimeBound(
  value: string | undefined,
  field: string,
): number | undefined {
  if (value === undefined || value.trim().length === 0) {
    return undefined;
  }
  const ms = Date.parse(value.trim());
  if (Number.isNaN(ms)) {
    throw new AppError({
      code: 'INVALID_INPUT',
      message: `Invalid "${field}" timestamp. Use ISO-8601 format.`,
      expose: true,
    });
  }
  return ms;
}

function sortNewestFirst(
  entries: ReadonlyArray<NormalizedLogEntry>,
): NormalizedLogEntry[] {
  return [...entries].sort((a, b) => {
    const aMs = a.timestamp !== null ? Date.parse(a.timestamp) : -1;
    const bMs = b.timestamp !== null ? Date.parse(b.timestamp) : -1;
    return bMs - aMs;
  });
}

export class LogsService {
  private readonly sources: LogSourceAdapter[];
  private readonly logger: Logger | undefined;
  private readonly timeoutMs: number;
  private readonly maxFileBytes: number;
  private readonly now: () => number;

  constructor(options: LogsServiceOptions = {}) {
    this.logger = options.logger;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_LOG_TIMEOUT_MS;
    this.maxFileBytes = options.maxFileBytes ?? DEFAULT_LOG_MAX_FILE_BYTES;
    this.now = options.now ?? (() => Date.now());
    this.sources = [];

    const hasFileSources =
      (options.allowedDirs?.length ?? 0) > 0 ||
      (options.allowedFiles?.length ?? 0) > 0;
    if (hasFileSources) {
      this.sources.push(
        createFileLogSource({
          allowedDirs: options.allowedDirs,
          allowedFiles: options.allowedFiles,
          maxFileBytes: this.maxFileBytes,
          logger: this.logger,
        }),
      );
    }

    if (options.dockerService !== undefined && (options.includeDocker ?? true)) {
      this.sources.push(createDockerLogSource(options.dockerService, this.logger));
    }

    for (const extra of options.extraSources ?? []) {
      this.sources.push(extra);
    }
  }

  private timestampIso(): string {
    return new Date(this.now()).toISOString();
  }

  private async collectEntries(options: {
    source?: string | undefined;
    sinceMs?: number | undefined;
    untilMs?: number | undefined;
  }): Promise<{
    entries: NormalizedLogEntry[];
    sourcesQueried: string[];
    sourceWarnings: string[];
  }> {
    const sourceFilter = options.source?.trim().toLowerCase() ?? '';
    const entries: NormalizedLogEntry[] = [];
    const sourcesQueried: string[] = [];
    const sourceWarnings: string[] = [];

    if (this.sources.length === 0) {
      sourceWarnings.push('No log sources are configured.');
      return { entries, sourcesQueried, sourceWarnings };
    }

    const settled = await Promise.allSettled(
      this.sources.map((adapter) =>
        withTimeout(
          () =>
            adapter.read({
              sinceMs: options.sinceMs,
              maxBytesPerFile: this.maxFileBytes,
            }),
          this.timeoutMs,
          adapter.id,
        ),
      ),
    );

    settled.forEach((result, index) => {
      const adapter = this.sources[index]!;
      if (result.status === 'rejected') {
        this.logger?.warn(
          { err: result.reason, sourceId: adapter.id },
          'Failed collecting logs from source adapter',
        );
        sourceWarnings.push(
          result.reason instanceof AppError
            ? result.reason.toPublicMessage()
            : `Log source "${adapter.id}" failed.`,
        );
        return;
      }

      sourcesQueried.push(...result.value.sourcesQueried);
      sourceWarnings.push(...result.value.warnings);
      entries.push(...result.value.entries);
    });

    const filtered = entries.filter((entry) => {
      if (
        sourceFilter.length > 0 &&
        !entry.source.toLowerCase().includes(sourceFilter) &&
        entry.sourceType.toLowerCase() !== sourceFilter
      ) {
        return false;
      }

      if (options.sinceMs !== undefined || options.untilMs !== undefined) {
        if (entry.timestamp === null) {
          return false;
        }
        const entryMs = Date.parse(entry.timestamp);
        if (Number.isNaN(entryMs)) {
          return false;
        }
        if (options.sinceMs !== undefined && entryMs < options.sinceMs) {
          return false;
        }
        if (options.untilMs !== undefined && entryMs > options.untilMs) {
          return false;
        }
      }

      return true;
    });

    return {
      entries: sortNewestFirst(filtered),
      sourcesQueried: [...new Set(sourcesQueried)].sort(),
      sourceWarnings,
    };
  }

  public async searchLogs(
    options: SearchLogsOptions = {},
  ): Promise<SearchLogsResult> {
    const sinceMs = parseTimeBound(options.since, 'since');
    const untilMs = parseTimeBound(options.until, 'until');
    if (sinceMs !== undefined && untilMs !== undefined && sinceMs > untilMs) {
      throw new AppError({
        code: 'INVALID_INPUT',
        message: '"since" must be earlier than or equal to "until".',
        expose: true,
      });
    }

    const query = options.query?.trim().toLowerCase() ?? '';
    const severities =
      options.severity === undefined
        ? null
        : new Set(
            Array.isArray(options.severity)
              ? options.severity
              : [options.severity],
          );

    const limit = Math.min(
      MAX_SEARCH_LIMIT,
      Math.max(1, Math.trunc(options.limit ?? DEFAULT_SEARCH_LIMIT)),
    );
    const offset = Math.min(
      MAX_SEARCH_OFFSET,
      Math.max(0, Math.trunc(options.offset ?? 0)),
    );
    const maxBytes = Math.min(
      MAX_OUTPUT_MAX_BYTES,
      Math.max(
        MIN_OUTPUT_MAX_BYTES,
        Math.trunc(options.maxBytes ?? DEFAULT_OUTPUT_MAX_BYTES),
      ),
    );

    const collected = await this.collectEntries({
      source: options.source,
      sinceMs,
      untilMs,
    });

    const matched = collected.entries.filter((entry) => {
      if (severities !== null && !severities.has(entry.severity)) {
        return false;
      }
      if (
        query.length > 0 &&
        !entry.message.toLowerCase().includes(query) &&
        !entry.source.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });

    const pageCandidates = matched.slice(offset, offset + limit);
    const returnedEntries: NormalizedLogEntry[] = [];
    let bytesReturned = 0;
    let truncated = false;

    for (const entry of pageCandidates) {
      const entryBytes = Buffer.byteLength(JSON.stringify(entry), 'utf8');
      if (bytesReturned + entryBytes > maxBytes) {
        truncated = true;
        break;
      }
      returnedEntries.push(entry);
      bytesReturned += entryBytes;
    }

    return {
      entries: returnedEntries,
      pagination: {
        total: matched.length,
        limit,
        offset,
        returned: returnedEntries.length,
        hasMore: offset + returnedEntries.length < matched.length,
      },
      truncated,
      bytesReturned,
      maxBytes,
      sourcesQueried: collected.sourcesQueried,
      sourceWarnings: collected.sourceWarnings,
      timestamp: this.timestampIso(),
    };
  }

  public async getRecentErrors(
    options: GetRecentErrorsOptions = {},
  ): Promise<RecentErrorsResult> {
    const sinceMs = parseTimeBound(options.since, 'since');
    const untilMs = parseTimeBound(options.until, 'until');
    if (sinceMs !== undefined && untilMs !== undefined && sinceMs > untilMs) {
      throw new AppError({
        code: 'INVALID_INPUT',
        message: '"since" must be earlier than or equal to "until".',
        expose: true,
      });
    }

    const limit = Math.min(
      MAX_ERROR_LIMIT,
      Math.max(1, Math.trunc(options.limit ?? DEFAULT_ERROR_LIMIT)),
    );
    const groupLimit = Math.min(
      MAX_GROUP_LIMIT,
      Math.max(1, Math.trunc(options.groupLimit ?? DEFAULT_GROUP_LIMIT)),
    );

    const collected = await this.collectEntries({
      source: options.source,
      sinceMs,
      untilMs,
    });

    const errorEntries = collected.entries.filter(
      (entry) => entry.severity === 'ERROR' || entry.severity === 'FATAL',
    );

    return {
      errors: errorEntries.slice(0, limit),
      groupedErrors: groupRepeatedErrors(errorEntries, groupLimit),
      totalErrorCount: errorEntries.length,
      spikeFindings: detectErrorSpikes(
        errorEntries,
        options.bucketMinutes ?? 5,
      ),
      correlatedEvents: correlateEvents(
        collected.entries,
        options.correlationWindowSeconds ?? 60,
      ),
      sourcesQueried: collected.sourcesQueried,
      sourceWarnings: collected.sourceWarnings,
      timestamp: this.timestampIso(),
    };
  }

  public async getLogSummary(
    options: GetLogSummaryOptions = {},
  ): Promise<LogSummaryResult> {
    const sinceMs = parseTimeBound(options.since, 'since');
    const untilMs = parseTimeBound(options.until, 'until');
    if (sinceMs !== undefined && untilMs !== undefined && sinceMs > untilMs) {
      throw new AppError({
        code: 'INVALID_INPUT',
        message: '"since" must be earlier than or equal to "until".',
        expose: true,
      });
    }

    const topErrorsLimit = Math.min(
      MAX_GROUP_LIMIT,
      Math.max(1, Math.trunc(options.topErrorsLimit ?? DEFAULT_GROUP_LIMIT)),
    );

    const collected = await this.collectEntries({
      source: options.source,
      sinceMs,
      untilMs,
    });

    const countsBySeverity: Record<LogSeverity, number> = {
      DEBUG: 0,
      INFO: 0,
      WARN: 0,
      ERROR: 0,
      FATAL: 0,
    };

    const sourceMap = new Map<
      string,
      { sourceType: LogSourceType; count: number; errorCount: number }
    >();

    for (const entry of collected.entries) {
      countsBySeverity[entry.severity]++;
      const current = sourceMap.get(entry.source) ?? {
        sourceType: entry.sourceType,
        count: 0,
        errorCount: 0,
      };
      current.count++;
      if (entry.severity === 'ERROR' || entry.severity === 'FATAL') {
        current.errorCount++;
      }
      sourceMap.set(entry.source, current);
    }

    const sourceDistribution = [...sourceMap.entries()]
      .map(([source, stats]) => ({
        source,
        sourceType: stats.sourceType,
        count: stats.count,
        errorCount: stats.errorCount,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      totalEntries: collected.entries.length,
      countsBySeverity,
      topErrors: groupRepeatedErrors(collected.entries, topErrorsLimit),
      sourceDistribution,
      spikeFindings: detectErrorSpikes(
        collected.entries,
        options.bucketMinutes ?? 5,
      ),
      sourcesQueried: collected.sourcesQueried,
      sourceWarnings: collected.sourceWarnings,
      timestamp: this.timestampIso(),
    };
  }
}
