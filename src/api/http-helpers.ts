import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Logger } from 'pino';
import type { z } from 'zod';
import type { AuditService } from '../security/audit.js';
import type { PermissionService, ToolCategory } from '../security/permissions.js';
import type { DockerService } from '../services/docker.service.js';
import type { GitHubService } from '../services/github.service.js';
import type { HealthService } from '../services/health.service.js';
import type { LogsService } from '../services/logs.service.js';
import { redactLogMessage } from '../services/logs.service.js';
import type { SystemService } from '../services/system.service.js';
import { AppError, type ErrorCode } from '../utils/errors.js';

export interface ApiDeps {
  systemService: SystemService;
  dockerService: DockerService;
  logsService: LogsService;
  healthService: HealthService;
  githubService: GitHubService;
  permissionService: PermissionService;
  auditService: AuditService;
  logger: Logger;
}

export interface ApiMeta {
  requestId: string;
  timestamp: string;
}

export interface ApiSuccessEnvelope<T> {
  ok: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorEnvelope {
  ok: false;
  error: {
    code: string;
    message: string;
  };
  meta: ApiMeta;
}

export function getRequestId(request: FastifyRequest, reply: FastifyReply): string {
  const fromHeader = reply.getHeader('x-request-id');
  if (typeof fromHeader === 'string' && fromHeader.length > 0) {
    return fromHeader;
  }
  return request.id;
}

export function mapErrorToHttpStatus(code: ErrorCode): number {
  switch (code) {
    case 'INVALID_INPUT':
      return 400;
    case 'PERMISSION_DENIED':
      return 403;
    case 'NOT_FOUND':
      return 404;
    case 'CONFIG_ERROR':
    case 'DEPENDENCY_UNAVAILABLE':
      return 503;
    case 'INTERNAL_ERROR':
    default:
      return 500;
  }
}

export function sendSuccess<T>(
  request: FastifyRequest,
  reply: FastifyReply,
  data: T,
  statusCode = 200,
): ApiSuccessEnvelope<T> {
  const envelope: ApiSuccessEnvelope<T> = {
    ok: true,
    data,
    meta: {
      requestId: getRequestId(request, reply),
      timestamp: new Date().toISOString(),
    },
  };
  void reply.code(statusCode);
  return envelope;
}

export function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: number,
  code: string,
  message: string,
): ApiErrorEnvelope {
  const safeMessage = redactLogMessage(message);
  void reply.code(statusCode);
  return {
    ok: false,
    error: {
      code,
      message: safeMessage,
    },
    meta: {
      requestId: getRequestId(request, reply),
      timestamp: new Date().toISOString(),
    },
  };
}

export function parseOrThrow<T extends z.ZodType>(
  schema: T,
  value: unknown,
  label: string,
): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue?.path.length ? issue.path.join('.') : label;
    const message = issue?.message ?? 'Invalid request parameter';
    throw new AppError({
      code: 'INVALID_INPUT',
      message: `Invalid ${label} (${field}): ${message}`,
      expose: true,
    });
  }
  return result.data;
}

function parseQueryBoolean(raw: string | undefined): boolean | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return undefined;
}

export function coerceOptionalBoolean(
  schema: z.ZodType<boolean | undefined>,
  raw: unknown,
  field: string,
): boolean | undefined {
  if (raw === undefined || raw === '') {
    return undefined;
  }
  if (typeof raw === 'boolean') {
    return schema.parse(raw);
  }
  if (typeof raw === 'string') {
    const parsed = parseQueryBoolean(raw);
    if (parsed !== undefined) {
      return parsed;
    }
  }
  throw new AppError({
    code: 'INVALID_INPUT',
    message: `Invalid query (${field}): must be "true" or "false"`,
    expose: true,
  });
}

function isCategoryAllowed(
  permissionService: PermissionService,
  category: ToolCategory,
): boolean {
  const policy = permissionService.describePolicy();
  return policy.allowedCategories.includes(category);
}

/**
 * Enforces category permissions, records redacted audit entries, and returns
 * a consistent `{ ok, data, meta }` envelope for every REST route.
 */
export async function executeApiOperation<T>(
  deps: ApiDeps,
  request: FastifyRequest,
  reply: FastifyReply,
  meta: {
    category: ToolCategory;
    operation: string;
    target?: string | null | undefined;
    args?: unknown;
  },
  handler: () => Promise<T>,
): Promise<ApiSuccessEnvelope<T> | ApiErrorEnvelope> {
  const startedMs = Date.now();
  const requestId = getRequestId(request, reply);

  if (!isCategoryAllowed(deps.permissionService, meta.category)) {
    deps.auditService.record({
      tool: `api:${meta.operation}`,
      category: meta.category,
      mode: 'read',
      operation: `api.${meta.operation}`,
      target: meta.target ?? null,
      outcome: 'denied',
      durationMs: Date.now() - startedMs,
      requestId,
      transport: 'http',
      errorCode: 'PERMISSION_DENIED',
      args: meta.args,
    });
    return sendError(
      request,
      reply,
      403,
      'PERMISSION_DENIED',
      `Category "${meta.category}" is disabled by security policy.`,
    );
  }

  try {
    const data = await handler();
    deps.auditService.record({
      tool: `api:${meta.operation}`,
      category: meta.category,
      mode: 'read',
      operation: `api.${meta.operation}`,
      target: meta.target ?? null,
      outcome: 'success',
      durationMs: Date.now() - startedMs,
      requestId,
      transport: 'http',
      args: meta.args,
    });
    return sendSuccess(request, reply, data);
  } catch (error) {
    if (error instanceof AppError) {
      deps.auditService.record({
        tool: `api:${meta.operation}`,
        category: meta.category,
        mode: 'read',
        operation: `api.${meta.operation}`,
        target: meta.target ?? null,
        outcome: error.code === 'PERMISSION_DENIED' ? 'denied' : 'error',
        durationMs: Date.now() - startedMs,
        requestId,
        transport: 'http',
        errorCode: error.code,
        args: meta.args,
      });
      return sendError(
        request,
        reply,
        mapErrorToHttpStatus(error.code),
        error.code,
        error.toPublicMessage(),
      );
    }

    deps.logger.error(
      { err: error, operation: meta.operation, requestId },
      'Unexpected REST API error',
    );
    deps.auditService.record({
      tool: `api:${meta.operation}`,
      category: meta.category,
      mode: 'read',
      operation: `api.${meta.operation}`,
      target: meta.target ?? null,
      outcome: 'error',
      durationMs: Date.now() - startedMs,
      requestId,
      transport: 'http',
      errorCode: 'INTERNAL_ERROR',
      args: meta.args,
    });
    return sendError(
      request,
      reply,
      500,
      'INTERNAL_ERROR',
      'An internal server error occurred.',
    );
  }
}
