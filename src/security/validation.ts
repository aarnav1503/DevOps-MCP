import { randomUUID } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppError } from '../utils/errors.js';
import { constantTimeEqual } from './confirmation.js';

const REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{1,64}$/;
const LOOPBACK_HOSTS = new Set([
  '127.0.0.1',
  'localhost',
  '::1',
  '[::1]',
]);

export function isLoopbackHost(host: string): boolean {
  return LOOPBACK_HOSTS.has(host.trim().toLowerCase());
}

/**
 * Prevent accidental unauthenticated exposure of the MCP HTTP transport to
 * non-loopback network interfaces.
 */
export function assertSafeHttpBinding(options: {
  host: string;
  apiKey?: string | undefined;
  requireAuthForNonLoopback?: boolean | undefined;
}): { isLoopback: boolean; authEnabled: boolean } {
  const isLoopback = isLoopbackHost(options.host);
  const authEnabled =
    options.apiKey !== undefined && options.apiKey.trim().length > 0;
  const requireAuth = options.requireAuthForNonLoopback ?? true;

  if (!isLoopback && !authEnabled && requireAuth) {
    throw new AppError({
      code: 'CONFIG_ERROR',
      message:
        'Binding MCP HTTP server to a non-loopback host requires MCP_HTTP_API_KEY (or set SECURITY_REQUIRE_HTTP_AUTH_FOR_NON_LOOPBACK=false intentionally).',
      expose: true,
    });
  }

  return { isLoopback, authEnabled };
}

export function extractOrCreateRequestId(request: FastifyRequest): string {
  const header = request.headers['x-request-id'];
  const candidate = Array.isArray(header) ? header[0] : header;
  if (typeof candidate === 'string' && REQUEST_ID_PATTERN.test(candidate.trim())) {
    return candidate.trim();
  }
  return randomUUID();
}

export function createSecurityHeadersHook() {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const requestId = extractOrCreateRequestId(request);
    reply.header('x-request-id', requestId);
    reply.header('x-content-type-options', 'nosniff');
    reply.header('x-frame-options', 'DENY');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('cache-control', 'no-store');
  };
}

/**
 * Optional constant-time Bearer API key authentication hook for MCP HTTP
 * endpoints. Skips liveness `/health` so orchestration probes keep working.
 */
export function createBearerAuthHook(options: {
  apiKey: string;
  protectedPath: string;
}) {
  const expectedKey = options.apiKey.trim();

  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const requestPath = request.url.split('?')[0] ?? request.url;
    if (requestPath !== options.protectedPath) {
      return;
    }

    const authHeader = request.headers.authorization;
    const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader;
    if (typeof rawHeader !== 'string' || !rawHeader.startsWith('Bearer ')) {
      void reply
        .code(401)
        .header('www-authenticate', 'Bearer realm="devops-mcp"')
        .send({
          jsonrpc: '2.0',
          error: { code: -32001, message: 'Authentication required' },
          id: null,
        });
      return;
    }

    const providedToken = rawHeader.slice('Bearer '.length).trim();
    if (
      providedToken.length === 0 ||
      !constantTimeEqual(providedToken, expectedKey)
    ) {
      void reply
        .code(401)
        .header('www-authenticate', 'Bearer realm="devops-mcp", error="invalid_token"')
        .send({
          jsonrpc: '2.0',
          error: { code: -32001, message: 'Invalid bearer token' },
          id: null,
        });
    }
  };
}

export interface RateLimiterOptions {
  maxRequestsPerMinute: number;
  now?: (() => number) | undefined;
}

/**
 * Lightweight fixed-window per-client-IP rate limiter for HTTP MCP transport.
 * Memory is bounded by periodic stale bucket cleanup.
 */
export function createRateLimitHook(options: RateLimiterOptions) {
  const maxRequests = Math.max(0, Math.trunc(options.maxRequestsPerMinute));
  const now = options.now ?? (() => Date.now());
  const windowMs = 60_000;
  const buckets = new Map<string, { count: number; resetAtMs: number }>();

  const prune = (currentMs: number): void => {
    if (buckets.size < 256) {
      return;
    }
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.resetAtMs <= currentMs) {
        buckets.delete(key);
      }
    }
  };

  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (maxRequests === 0 || request.method === 'OPTIONS') {
      return;
    }
    const requestPath = request.url.split('?')[0] ?? request.url;
    if (requestPath === '/health') {
      return;
    }

    const currentMs = now();
    prune(currentMs);

    const key = request.ip || 'unknown';
    let bucket = buckets.get(key);
    if (bucket === undefined || bucket.resetAtMs <= currentMs) {
      bucket = { count: 0, resetAtMs: currentMs + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count++;
    const remaining = Math.max(0, maxRequests - bucket.count);
    reply.header('x-ratelimit-limit', String(maxRequests));
    reply.header('x-ratelimit-remaining', String(remaining));

    if (bucket.count > maxRequests) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((bucket.resetAtMs - currentMs) / 1000),
      );
      void reply
        .code(429)
        .header('retry-after', String(retryAfterSec))
        .send({
          jsonrpc: '2.0',
          error: { code: -32002, message: 'Rate limit exceeded' },
          id: null,
        });
    }
  };
}
