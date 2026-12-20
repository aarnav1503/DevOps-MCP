import type { McpServer } from '@modelcontextprotocol/server';
import type { Logger } from 'pino';
import { z } from 'zod';
import {
  DEFAULT_ERROR_LIMIT,
  DEFAULT_GROUP_LIMIT,
  DEFAULT_OUTPUT_MAX_BYTES,
  DEFAULT_SEARCH_LIMIT,
  LOG_SEVERITIES,
  MAX_ERROR_LIMIT,
  MAX_GROUP_LIMIT,
  MAX_OUTPUT_MAX_BYTES,
  MAX_SEARCH_LIMIT,
  MAX_SEARCH_OFFSET,
  MIN_OUTPUT_MAX_BYTES,
  type LogsService,
} from '../../services/logs.service.js';
import { formatToolError } from '../../utils/errors.js';

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const severitySchema = z.enum(LOG_SEVERITIES);

const sourceFilterSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .refine(
    (val) => !val.includes('..') && !val.includes('/') && !val.includes('\\') && !val.includes('\0'),
    'Source filter must be a logical source name or type (e.g., "docker:api", "file:app.log", "docker", or "file"), not a filesystem path',
  )
  .optional()
  .describe('Optional filter by logical source name or type (e.g. "docker:api", "file", "docker")');

const isoTimestampSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Must be a valid ISO-8601 timestamp')
  .optional();

const normalizedLogEntrySchema = z.object({
  source: z.string(),
  sourceType: z.enum(['docker', 'file', 'custom']),
  stream: z.enum(['stdout', 'stderr', 'file']),
  severity: severitySchema,
  timestamp: z.string().nullable(),
  message: z.string(),
  fingerprint: z.string(),
});

const groupedErrorSchema = z.object({
  fingerprint: z.string(),
  severity: z.enum(['ERROR', 'FATAL']),
  sampleMessage: z.string(),
  count: z.number().int().positive(),
  sources: z.array(z.string()),
  firstSeen: z.string().nullable(),
  lastSeen: z.string().nullable(),
});

const spikeFindingSchema = z.object({
  windowStart: z.string(),
  windowEnd: z.string(),
  bucketMinutes: z.number().int().positive(),
  errorCount: z.number().int().positive(),
  baselineAverage: z.number().nonnegative(),
  ratio: z.number().positive(),
  topSources: z.array(z.string()),
});

const correlatedEventSchema = z.object({
  startTime: z.string(),
  endTime: z.string(),
  eventCount: z.number().int().positive(),
  errorCount: z.number().int().positive(),
  sources: z.array(z.string()),
  severities: z.array(severitySchema),
  sampleMessages: z.array(z.string()),
});

const searchLogsInputSchema = z
  .object({
    query: z
      .string()
      .trim()
      .max(200)
      .optional()
      .describe('Optional plain-text case-insensitive search substring'),
    severity: z
      .union([severitySchema, z.array(severitySchema).min(1).max(5)])
      .optional()
      .describe('Filter by severity level(s): DEBUG, INFO, WARN, ERROR, FATAL'),
    source: sourceFilterSchema,
    since: isoTimestampSchema.describe('Optional inclusive start timestamp (ISO-8601)'),
    until: isoTimestampSchema.describe('Optional inclusive end timestamp (ISO-8601)'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_SEARCH_LIMIT)
      .optional()
      .describe(`Maximum log entries to return (1–${MAX_SEARCH_LIMIT}, default ${DEFAULT_SEARCH_LIMIT})`),
    offset: z
      .number()
      .int()
      .min(0)
      .max(MAX_SEARCH_OFFSET)
      .optional()
      .describe(`Pagination offset (0–${MAX_SEARCH_OFFSET}, default 0)`),
    maxBytes: z
      .number()
      .int()
      .min(MIN_OUTPUT_MAX_BYTES)
      .max(MAX_OUTPUT_MAX_BYTES)
      .optional()
      .describe(`Maximum response payload size in bytes (${MIN_OUTPUT_MAX_BYTES}–${MAX_OUTPUT_MAX_BYTES}, default ${DEFAULT_OUTPUT_MAX_BYTES})`),
  })
  .strict();

const searchLogsOutputSchema = z.object({
  entries: z.array(normalizedLogEntrySchema),
  pagination: z.object({
    total: z.number().int().nonnegative(),
    limit: z.number().int().positive(),
    offset: z.number().int().nonnegative(),
    returned: z.number().int().nonnegative(),
    hasMore: z.boolean(),
  }),
  truncated: z.boolean(),
  bytesReturned: z.number().int().nonnegative(),
  maxBytes: z.number().int().positive(),
  sourcesQueried: z.array(z.string()),
  sourceWarnings: z.array(z.string()),
  timestamp: z.string(),
});

const getRecentErrorsInputSchema = z
  .object({
    source: sourceFilterSchema,
    since: isoTimestampSchema.describe('Optional inclusive start timestamp (ISO-8601)'),
    until: isoTimestampSchema.describe('Optional inclusive end timestamp (ISO-8601)'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_ERROR_LIMIT)
      .optional()
      .describe(`Maximum individual error entries to return (1–${MAX_ERROR_LIMIT}, default ${DEFAULT_ERROR_LIMIT})`),
    groupLimit: z
      .number()
      .int()
      .min(1)
      .max(MAX_GROUP_LIMIT)
      .optional()
      .describe(`Maximum grouped error patterns to return (1–${MAX_GROUP_LIMIT}, default ${DEFAULT_GROUP_LIMIT})`),
    bucketMinutes: z
      .number()
      .int()
      .min(1)
      .max(60)
      .optional()
      .describe('Time bucket size in minutes for spike detection (1–60, default 5)'),
    correlationWindowSeconds: z
      .number()
      .int()
      .min(5)
      .max(600)
      .optional()
      .describe('Time window in seconds for cross-source event correlation (5–600, default 60)'),
  })
  .strict();

const getRecentErrorsOutputSchema = z.object({
  errors: z.array(normalizedLogEntrySchema),
  groupedErrors: z.array(groupedErrorSchema),
  totalErrorCount: z.number().int().nonnegative(),
  spikeFindings: z.array(spikeFindingSchema),
  correlatedEvents: z.array(correlatedEventSchema),
  sourcesQueried: z.array(z.string()),
  sourceWarnings: z.array(z.string()),
  timestamp: z.string(),
});

const getLogSummaryInputSchema = z
  .object({
    source: sourceFilterSchema,
    since: isoTimestampSchema.describe('Optional inclusive start timestamp (ISO-8601)'),
    until: isoTimestampSchema.describe('Optional inclusive end timestamp (ISO-8601)'),
    topErrorsLimit: z
      .number()
      .int()
      .min(1)
      .max(MAX_GROUP_LIMIT)
      .optional()
      .describe(`Maximum frequent errors to return (1–${MAX_GROUP_LIMIT}, default ${DEFAULT_GROUP_LIMIT})`),
    bucketMinutes: z
      .number()
      .int()
      .min(1)
      .max(60)
      .optional()
      .describe('Time bucket size in minutes for spike detection (1–60, default 5)'),
  })
  .strict();

const getLogSummaryOutputSchema = z.object({
  totalEntries: z.number().int().nonnegative(),
  countsBySeverity: z.object({
    DEBUG: z.number().int().nonnegative(),
    INFO: z.number().int().nonnegative(),
    WARN: z.number().int().nonnegative(),
    ERROR: z.number().int().nonnegative(),
    FATAL: z.number().int().nonnegative(),
  }),
  topErrors: z.array(groupedErrorSchema),
  sourceDistribution: z.array(
    z.object({
      source: z.string(),
      sourceType: z.enum(['docker', 'file', 'custom']),
      count: z.number().int().nonnegative(),
      errorCount: z.number().int().nonnegative(),
    }),
  ),
  spikeFindings: z.array(spikeFindingSchema),
  sourcesQueried: z.array(z.string()),
  sourceWarnings: z.array(z.string()),
  timestamp: z.string(),
});

function toToolResult<T extends object>(payload: T) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
    structuredContent: payload as unknown as Record<string, unknown>,
  };
}

export function registerLogTools(
  server: McpServer,
  logsService: LogsService,
  logger: Logger,
): void {
  server.registerTool(
    'search_logs',
    {
      title: 'Search Logs',
      description:
        'Searches normalized, secret-redacted logs across explicitly configured host log files and Docker containers using plain-text queries, severity filters, source filters, time ranges, and pagination.',
      inputSchema: searchLogsInputSchema,
      outputSchema: searchLogsOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await logsService.searchLogs(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'search_logs');
      }
    },
  );

  server.registerTool(
    'get_recent_errors',
    {
      title: 'Get Recent Errors',
      description:
        'Retrieves recent ERROR and FATAL log entries, groups repeated error patterns with occurrence counts and timestamps, detects error frequency spikes, and correlates events across sources.',
      inputSchema: getRecentErrorsInputSchema,
      outputSchema: getRecentErrorsOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await logsService.getRecentErrors(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'get_recent_errors');
      }
    },
  );

  server.registerTool(
    'get_log_summary',
    {
      title: 'Get Log Summary',
      description:
        'Returns log counts by severity, most frequent error groups, per-source log distribution, and detected error spikes across configured log sources.',
      inputSchema: getLogSummaryInputSchema,
      outputSchema: getLogSummaryOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await logsService.getLogSummary(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'get_log_summary');
      }
    },
  );
}
