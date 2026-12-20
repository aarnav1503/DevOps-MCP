import { randomUUID } from 'node:crypto';
import { appendFile, stat } from 'node:fs/promises';
import type { Logger } from 'pino';
import { redactLogMessage } from '../services/logs.service.js';
import type { ToolAccessMode, ToolCategory } from './permissions.js';

export const DEFAULT_AUDIT_MAX_RECORDS = 500;
export const DEFAULT_AUDIT_RETENTION_HOURS = 24;
export const DEFAULT_AUDIT_MAX_FILE_BYTES = 5_242_880;
const MAX_REDACTION_DEPTH = 4;
const MAX_ARRAY_ITEMS = 20;
const MAX_STRING_LENGTH = 256;

const SENSITIVE_ARG_KEY_PATTERN =
  /(token|secret|password|passwd|api[-_]?key|auth|authorization|cookie|credential|private[-_]?key|headers|env|docker[-_]?host|socket[-_]?path)/i;

export type AuditOutcome = 'success' | 'denied' | 'error';

export interface AuditRecord {
  id: string;
  timestamp: string;
  tool: string;
  category: ToolCategory | 'unknown';
  mode: ToolAccessMode;
  operation: string;
  target: string | null;
  outcome: AuditOutcome;
  durationMs: number;
  requestId: string | null;
  sessionId: string | null;
  transport: 'stdio' | 'http';
  errorCode: string | null;
  args: Record<string, unknown>;
}

export interface RecordAuditInput {
  tool: string;
  category: ToolCategory | 'unknown';
  mode: ToolAccessMode;
  operation: string;
  target?: string | null | undefined;
  outcome: AuditOutcome;
  durationMs: number;
  requestId?: string | number | null | undefined;
  sessionId?: string | null | undefined;
  transport: 'stdio' | 'http';
  errorCode?: string | null | undefined;
  args?: unknown;
}

export interface AuditServiceOptions {
  enabled?: boolean | undefined;
  maxRecords?: number | undefined;
  retentionHours?: number | undefined;
  logFilePath?: string | undefined;
  maxFileBytes?: number | undefined;
  logger?: Logger | undefined;
  now?: (() => number) | undefined;
}

function redactAuditValue(value: unknown, depth: number): unknown {
  if (depth > MAX_REDACTION_DEPTH) {
    return '[TRUNCATED_DEPTH]';
  }
  if (value === null || value === undefined) {
    return value ?? null;
  }
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isFinite(value) ? value : String(value);
  }
  if (typeof value === 'string') {
    const truncated =
      value.length > MAX_STRING_LENGTH
        ? `${value.slice(0, MAX_STRING_LENGTH)}...[truncated]`
        : value;
    return redactLogMessage(truncated);
  }
  if (Array.isArray(value)) {
    const items = value
      .slice(0, MAX_ARRAY_ITEMS)
      .map((item) => redactAuditValue(item, depth + 1));
    if (value.length > MAX_ARRAY_ITEMS) {
      items.push(`[+${value.length - MAX_ARRAY_ITEMS} more]`);
    }
    return items;
  }
  if (typeof value === 'object') {
    const redacted: Record<string, unknown> = {};
    for (const [key, entryValue] of Object.entries(
      value as Record<string, unknown>,
    )) {
      redacted[key] = SENSITIVE_ARG_KEY_PATTERN.test(key)
        ? '[REDACTED]'
        : redactAuditValue(entryValue, depth + 1);
    }
    return redacted;
  }
  return '[UNSUPPORTED_TYPE]';
}

export function redactAuditArgs(args: unknown): Record<string, unknown> {
  if (args === null || args === undefined || typeof args !== 'object' || Array.isArray(args)) {
    return {};
  }
  return redactAuditValue(args, 0) as Record<string, unknown>;
}

/**
 * Extract a concise, non-secret logical target identifier for audit records
 * (container ID, monitored service alias, owner/repo, log source, etc.).
 */
export function extractAuditTarget(args: unknown): string | null {
  if (args === null || args === undefined || typeof args !== 'object') {
    return null;
  }
  const record = args as Record<string, unknown>;

  if (typeof record['containerId'] === 'string') {
    return redactLogMessage(record['containerId']).slice(0, 128);
  }
  if (typeof record['service'] === 'string') {
    return redactLogMessage(record['service']).slice(0, 128);
  }
  if (typeof record['repo'] === 'string') {
    const owner =
      typeof record['owner'] === 'string' && record['owner'].trim().length > 0
        ? `${record['owner'].trim()}/`
        : '';
    const base = `${owner}${record['repo'].trim()}`;
    const runId =
      typeof record['runId'] === 'number' ? `#run:${record['runId']}` : '';
    return redactLogMessage(`${base}${runId}`).slice(0, 128);
  }
  if (typeof record['owner'] === 'string' && record['owner'].trim().length > 0) {
    return redactLogMessage(record['owner'].trim()).slice(0, 128);
  }
  if (typeof record['source'] === 'string' && record['source'].trim().length > 0) {
    return redactLogMessage(record['source'].trim()).slice(0, 128);
  }
  return null;
}

/**
 * Bounded, secret-redacting audit log service supporting structured stderr
 * emission, in-memory TTL retention (for future REST `/api/v1/activity`), and
 * optional size-capped append-only JSONL file persistence.
 */
export class AuditService {
  private readonly enabled: boolean;
  private readonly maxRecords: number;
  private readonly retentionMs: number;
  private readonly logFilePath: string | null;
  private readonly maxFileBytes: number;
  private readonly logger: Logger | undefined;
  private readonly now: () => number;
  private readonly records: AuditRecord[] = [];
  private fileWriteQueue: Promise<void> = Promise.resolve();

  constructor(options: AuditServiceOptions = {}) {
    this.enabled = options.enabled ?? true;
    this.maxRecords = Math.max(
      10,
      Math.trunc(options.maxRecords ?? DEFAULT_AUDIT_MAX_RECORDS),
    );
    this.retentionMs =
      Math.max(1, Math.trunc(options.retentionHours ?? DEFAULT_AUDIT_RETENTION_HOURS)) *
      3_600_000;
    this.logFilePath =
      options.logFilePath !== undefined &&
      options.logFilePath.trim().length > 0 &&
      !options.logFilePath.includes('\0')
        ? options.logFilePath.trim()
        : null;
    this.maxFileBytes = Math.max(
      10_240,
      Math.trunc(options.maxFileBytes ?? DEFAULT_AUDIT_MAX_FILE_BYTES),
    );
    this.logger = options.logger;
    this.now = options.now ?? (() => Date.now());
  }

  private pruneExpired(): void {
    const cutoffMs = this.now() - this.retentionMs;
    while (this.records.length > 0) {
      const oldest = this.records[this.records.length - 1];
      if (oldest === undefined) {
        break;
      }
      if (Date.parse(oldest.timestamp) < cutoffMs) {
        this.records.pop();
      } else {
        break;
      }
    }
  }

  private enqueueFileAppend(record: AuditRecord): void {
    if (this.logFilePath === null) {
      return;
    }
    const filePath = this.logFilePath;
    const line = `${JSON.stringify(record)}\n`;

    this.fileWriteQueue = this.fileWriteQueue
      .then(async () => {
        try {
          const info = await stat(filePath);
          if (info.size + Buffer.byteLength(line, 'utf8') > this.maxFileBytes) {
            this.logger?.warn(
              { maxFileBytes: this.maxFileBytes },
              'Audit log file reached maximum size; skipping file append',
            );
            return;
          }
        } catch (error) {
          const code =
            typeof error === 'object' && error !== null
              ? (error as { code?: unknown }).code
              : undefined;
          if (code !== 'ENOENT') {
            this.logger?.warn({ err: error }, 'Unable to stat audit log file');
            return;
          }
        }

        await appendFile(filePath, line, { encoding: 'utf8', mode: 0o600 });
      })
      .catch((error: unknown) => {
        this.logger?.warn({ err: error }, 'Failed to write audit record to file');
      });
  }

  public async flush(): Promise<void> {
    await this.fileWriteQueue;
  }

  public record(input: RecordAuditInput): AuditRecord | null {
    if (!this.enabled) {
      return null;
    }

    const record: AuditRecord = {
      id: randomUUID(),
      timestamp: new Date(this.now()).toISOString(),
      tool: input.tool,
      category: input.category,
      mode: input.mode,
      operation: input.operation,
      target:
        input.target !== undefined ? input.target : extractAuditTarget(input.args),
      outcome: input.outcome,
      durationMs: Math.max(0, Math.round(input.durationMs)),
      requestId:
        input.requestId !== undefined && input.requestId !== null
          ? String(input.requestId)
          : null,
      sessionId: input.sessionId ?? null,
      transport: input.transport,
      errorCode: input.errorCode ?? null,
      args: redactAuditArgs(input.args),
    };

    this.records.unshift(record);
    if (this.records.length > this.maxRecords) {
      this.records.length = this.maxRecords;
    }
    this.pruneExpired();

    if (record.outcome === 'denied') {
      this.logger?.warn({ audit: record }, 'MCP audit: operation denied');
    } else if (record.outcome === 'error') {
      this.logger?.warn({ audit: record }, 'MCP audit: operation failed');
    } else {
      this.logger?.info({ audit: record }, 'MCP audit: operation succeeded');
    }

    this.enqueueFileAppend(record);
    return record;
  }

  public getRecent(
    options: {
      limit?: number | undefined;
      tool?: string | undefined;
      outcome?: AuditOutcome | undefined;
      since?: string | undefined;
    } = {},
  ): AuditRecord[] {
    this.pruneExpired();
    const limit = Math.min(
      this.maxRecords,
      Math.max(1, Math.trunc(options.limit ?? 50)),
    );
    const sinceMs =
      options.since !== undefined ? Date.parse(options.since) : Number.NaN;

    const filtered: AuditRecord[] = [];
    for (const record of this.records) {
      if (options.tool !== undefined && record.tool !== options.tool) {
        continue;
      }
      if (options.outcome !== undefined && record.outcome !== options.outcome) {
        continue;
      }
      if (!Number.isNaN(sinceMs) && Date.parse(record.timestamp) < sinceMs) {
        continue;
      }
      filtered.push(record);
      if (filtered.length >= limit) {
        break;
      }
    }
    return filtered;
  }
}
