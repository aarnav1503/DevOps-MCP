import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  LOG_SEVERITIES,
  MAX_ERROR_LIMIT,
  MAX_GROUP_LIMIT,
  MAX_OUTPUT_MAX_BYTES,
  MAX_SEARCH_LIMIT,
  MAX_SEARCH_OFFSET,
  MIN_OUTPUT_MAX_BYTES,
  type LogSeverity,
} from '../../services/logs.service.js';
import { AppError } from '../../utils/errors.js';
import {
  executeApiOperation,
  parseOrThrow,
  type ApiDeps,
} from '../http-helpers.js';

const sourceFilterSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .refine(
    (val) =>
      !val.includes('..') &&
      !val.includes('/') &&
      !val.includes('\\') &&
      !val.includes('\0'),
    'Source filter must be a logical alias, not a filesystem path',
  )
  .optional();

const isoTimestampSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Must be an ISO-8601 timestamp')
  .optional();

const searchLogsQuerySchema = z
  .object({
    query: z.string().trim().max(200).optional(),
    severity: z.string().trim().max(64).optional(),
    source: sourceFilterSchema,
    since: isoTimestampSchema,
    until: isoTimestampSchema,
    limit: z.coerce.number().int().min(1).max(MAX_SEARCH_LIMIT).optional(),
    offset: z.coerce.number().int().min(0).max(MAX_SEARCH_OFFSET).optional(),
    maxBytes: z.coerce
      .number()
      .int()
      .min(MIN_OUTPUT_MAX_BYTES)
      .max(MAX_OUTPUT_MAX_BYTES)
      .optional(),
  })
  .strict();

const recentErrorsQuerySchema = z
  .object({
    source: sourceFilterSchema,
    since: isoTimestampSchema,
    until: isoTimestampSchema,
    limit: z.coerce.number().int().min(1).max(MAX_ERROR_LIMIT).optional(),
    groupLimit: z.coerce.number().int().min(1).max(MAX_GROUP_LIMIT).optional(),
    bucketMinutes: z.coerce.number().int().min(1).max(60).optional(),
    correlationWindowSeconds: z.coerce.number().int().min(5).max(600).optional(),
  })
  .strict();

const summaryQuerySchema = z
  .object({
    source: sourceFilterSchema,
    since: isoTimestampSchema,
    until: isoTimestampSchema,
    topErrorsLimit: z.coerce.number().int().min(1).max(MAX_GROUP_LIMIT).optional(),
    bucketMinutes: z.coerce.number().int().min(1).max(60).optional(),
  })
  .strict();

function parseSeverityCsv(raw: string | undefined): LogSeverity[] | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const allowed = new Set<string>(LOG_SEVERITIES);
  const items = raw
    .split(',')
    .map((item) => item.trim().toUpperCase())
    .filter((item) => item.length > 0);
  if (items.length === 0) return undefined;
  for (const item of items) {
    if (!allowed.has(item)) {
      throw new AppError({
        code: 'INVALID_INPUT',
        message: `Invalid severity value. Allowed: ${LOG_SEVERITIES.join(', ')}`,
        expose: true,
      });
    }
  }
  return items as LogSeverity[];
}

export async function registerLogRoutes(
  app: FastifyInstance,
  deps: ApiDeps,
): Promise<void> {
  app.get('/search', (request, reply) => {
    const query = parseOrThrow(searchLogsQuerySchema, request.query, 'query');
    const severity = parseSeverityCsv(query.severity);
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'logs',
        operation: 'logs.search',
        target: query.source ?? null,
        args: { ...query, severity },
      },
      () =>
        deps.logsService.searchLogs({
          query: query.query,
          severity,
          source: query.source,
          since: query.since,
          until: query.until,
          limit: query.limit,
          offset: query.offset,
          maxBytes: query.maxBytes,
        }),
    );
  });

  app.get('/errors', (request, reply) => {
    const query = parseOrThrow(recentErrorsQuerySchema, request.query, 'query');
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'logs',
        operation: 'logs.errors',
        target: query.source ?? null,
        args: query,
      },
      () => deps.logsService.getRecentErrors(query),
    );
  });

  app.get('/summary', (request, reply) => {
    const query = parseOrThrow(summaryQuerySchema, request.query, 'query');
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'logs',
        operation: 'logs.summary',
        target: query.source ?? null,
        args: query,
      },
      () => deps.logsService.getLogSummary(query),
    );
  });
}
