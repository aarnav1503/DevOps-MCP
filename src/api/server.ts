import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from 'fastify';
import { constantTimeEqual } from '../security/confirmation.js';
import {
  assertSafeHttpBinding,
  createRateLimitHook,
  createSecurityHeadersHook,
} from '../security/validation.js';
import { AppError } from '../utils/errors.js';
import {
  getRequestId,
  mapErrorToHttpStatus,
  sendError,
  type ApiDeps,
} from './http-helpers.js';
import { registerAuditRoutes } from './routes/audit.routes.js';
import { registerDashboardRoutes } from './routes/dashboard.routes.js';
import { registerDockerRoutes } from './routes/docker.routes.js';
import { registerGitHubRoutes } from './routes/github.routes.js';
import { registerHealthRoutes } from './routes/health.routes.js';
import { registerLogRoutes } from './routes/logs.routes.js';
import { registerSystemRoutes } from './routes/system.routes.js';

export interface ApiServerOptions {
  host: string;
  port: number;
  apiKey?: string | undefined;
  corsOrigins?: string[] | undefined;
  rateLimitPerMinute?: number | undefined;
  bodyLimitBytes?: number | undefined;
  requireAuthForNonLoopback?: boolean | undefined;
  deps: ApiDeps;
}

export interface RunningApiServer {
  readonly app: FastifyInstance;
  readonly host: string;
  readonly port: number;
  readonly url: string;
  close(): Promise<void>;
}

function createCorsHook(allowedOrigins: ReadonlyArray<string>) {
  const allowSet = new Set(allowedOrigins.map((origin) => origin.trim()));

  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const originHeader = request.headers.origin;
    const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;

    if (typeof origin === 'string' && origin.length > 0 && allowSet.has(origin)) {
      reply.header('access-control-allow-origin', origin);
      reply.header('vary', 'Origin');
      reply.header('access-control-allow-methods', 'GET, OPTIONS');
      reply.header(
        'access-control-allow-headers',
        'Authorization, Content-Type, X-Request-Id',
      );
      reply.header('access-control-max-age', '600');
    }

    if (request.method === 'OPTIONS') {
      void reply.code(204).send();
    }
  };
}

function createApiAuthHook(apiKey: string) {
  const expectedKey = apiKey.trim();

  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (request.method === 'OPTIONS') {
      return;
    }
    const requestPath = (request.url.split('?')[0] ?? request.url).replace(
      /\/+$/,
      '',
    );
    if (
      requestPath === '' ||
      requestPath === '/health' ||
      requestPath === '/api/v1/health'
    ) {
      return;
    }

    const authHeader = request.headers.authorization;
    const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader;
    if (typeof rawHeader !== 'string' || !rawHeader.startsWith('Bearer ')) {
      void reply
        .header('www-authenticate', 'Bearer realm="devops-mcp-api"')
        .send(
          sendError(
            request,
            reply,
            401,
            'UNAUTHORIZED',
            'Authentication required.',
          ),
        );
      return;
    }

    const token = rawHeader.slice('Bearer '.length).trim();
    if (token.length === 0 || !constantTimeEqual(token, expectedKey)) {
      void reply
        .header(
          'www-authenticate',
          'Bearer realm="devops-mcp-api", error="invalid_token"',
        )
        .send(
          sendError(
            request,
            reply,
            401,
            'UNAUTHORIZED',
            'Invalid bearer token.',
          ),
        );
    }
  };
}

/**
 * Create the Fastify REST API application reusing the shared DevOps service
 * layer, PermissionService, and AuditService. Read-only GET endpoints only.
 */
export async function createApiApp(
  options: ApiServerOptions,
): Promise<FastifyInstance> {
  const bindingCheck = assertSafeHttpBinding({
    host: options.host,
    apiKey: options.apiKey,
    requireAuthForNonLoopback: options.requireAuthForNonLoopback,
  });

  if (!bindingCheck.isLoopback && !bindingCheck.authEnabled) {
    options.deps.logger.warn(
      { host: options.host },
      'REST API bound to non-loopback host without API_KEY',
    );
  }

  const app = Fastify({
    logger: false,
    bodyLimit: options.bodyLimitBytes ?? 131_072,
  });

  app.addHook('onRequest', createSecurityHeadersHook());

  if (options.corsOrigins !== undefined && options.corsOrigins.length > 0) {
    app.addHook('onRequest', createCorsHook(options.corsOrigins));
  }

  app.addHook(
    'onRequest',
    createRateLimitHook({
      maxRequestsPerMinute: options.rateLimitPerMinute ?? 120,
    }),
  );

  if (options.apiKey !== undefined && options.apiKey.trim().length > 0) {
    app.addHook('onRequest', createApiAuthHook(options.apiKey));
  }

  app.addHook('onResponse', async (request, reply) => {
    options.deps.logger.info(
      {
        component: 'rest-api',
        requestId: getRequestId(request, reply),
        method: request.method,
        url: request.url.split('?')[0],
        statusCode: reply.statusCode,
      },
      'REST API request completed',
    );
  });

  app.setNotFoundHandler((request, reply) =>
    sendError(request, reply, 404, 'NOT_FOUND', 'Endpoint not found.'),
  );

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return sendError(
        request,
        reply,
        mapErrorToHttpStatus(error.code),
        error.code,
        error.toPublicMessage(),
      );
    }

    const statusCode =
      typeof (error as { statusCode?: unknown }).statusCode === 'number' &&
      (error as { statusCode: number }).statusCode >= 400 &&
      (error as { statusCode: number }).statusCode < 600
        ? (error as { statusCode: number }).statusCode
        : 500;

    options.deps.logger.warn(
      { err: error, statusCode, requestId: getRequestId(request, reply) },
      'REST API error handler triggered',
    );

    const message =
      statusCode >= 500
        ? 'An internal server error occurred.'
        : 'Invalid request.';

    return sendError(
      request,
      reply,
      statusCode,
      statusCode >= 500 ? 'INTERNAL_ERROR' : 'INVALID_INPUT',
      message,
    );
  });

  // Top-level liveness route
  app.get('/health', async () => ({
    status: 'ok',
    service: 'devops-mcp',
    version: '1.0.0',
    mode: 'api',
    timestamp: new Date().toISOString(),
  }));

  await app.register(registerSystemRoutes, {
    prefix: '/api/v1/system',
    ...options.deps,
  });
  await app.register(registerDockerRoutes, {
    prefix: '/api/v1/docker',
    ...options.deps,
  });
  await app.register(registerLogRoutes, {
    prefix: '/api/v1/logs',
    ...options.deps,
  });
  await app.register(registerHealthRoutes, {
    prefix: '/api/v1/health',
    ...options.deps,
  });
  await app.register(registerGitHubRoutes, {
    prefix: '/api/v1/github',
    ...options.deps,
  });
  await app.register(registerAuditRoutes, {
    prefix: '/api/v1/audit',
    ...options.deps,
  });
  await app.register(registerDashboardRoutes, {
    prefix: '/api/v1/dashboard',
    ...options.deps,
  });

  return app;
}

export async function startApiServer(
  options: ApiServerOptions,
): Promise<RunningApiServer> {
  const app = await createApiApp(options);
  try {
    await app.listen({ host: options.host, port: options.port });
  } catch (error) {
    await app.close();
    throw error;
  }

  const address = app.server.address();
  const boundPort =
    address !== null && typeof address === 'object'
      ? address.port
      : options.port;
  const boundHost =
    address !== null && typeof address === 'object'
      ? address.address
      : options.host;
  const displayHost =
    boundHost.includes(':') && !boundHost.startsWith('[')
      ? `[${boundHost}]`
      : boundHost;
  const url = `http://${displayHost}:${boundPort}`;

  options.deps.logger.info(
    { component: 'rest-api', url },
    'DevOps MCP REST API started',
  );

  let closePromise: Promise<void> | undefined;
  return {
    app,
    host: boundHost,
    port: boundPort,
    url,
    close(): Promise<void> {
      if (closePromise === undefined) {
        closePromise = app.close().then(() => {
          options.deps.logger.info(
            { component: 'rest-api' },
            'DevOps MCP REST API stopped',
          );
        });
      }
      return closePromise;
    },
  };
}
