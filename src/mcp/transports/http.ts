import {
  createMcpFastifyApp,
  type CreateMcpFastifyAppOptions,
} from '@modelcontextprotocol/fastify';
import {
  toNodeHandler,
  type NodeIncomingMessageLike,
} from '@modelcontextprotocol/node';
import {
  createMcpHandler,
  type SdkLogger,
} from '@modelcontextprotocol/server';
import type { FastifyInstance } from 'fastify';
import type { Logger } from 'pino';
import { AuditService } from '../../security/audit.js';
import { PermissionService } from '../../security/permissions.js';
import {
  assertSafeHttpBinding,
  createBearerAuthHook,
  createRateLimitHook,
  createSecurityHeadersHook,
} from '../../security/validation.js';
import { DockerService } from '../../services/docker.service.js';
import { GitHubService } from '../../services/github.service.js';
import { HealthService } from '../../services/health.service.js';
import { LogsService } from '../../services/logs.service.js';
import { SystemService } from '../../services/system.service.js';
import {
  createMcpServer,
  SERVER_METADATA,
  type CreateMcpServerOptions,
} from '../server.js';

export interface HttpTransportOptions {
  host: string;
  port: number;
  path: string;
  allowedHosts?: string[] | undefined;
  allowedOrigins?: string[] | undefined;
  apiKey?: string | undefined;
  requireAuthForNonLoopback?: boolean | undefined;
  rateLimitPerMinute?: number | undefined;
  serverOptions: Omit<CreateMcpServerOptions, 'transport'>;
  logger: Logger;
}

export interface RunningHttpServer {
  readonly app: FastifyInstance;
  readonly host: string;
  readonly port: number;
  readonly path: string;
  readonly url: string;
  close(): Promise<void>;
}

function createSdkLogger(logger: Logger): SdkLogger {
  return {
    debug: (...args: unknown[]) => {
      logger.debug({ sdkArgs: args, transport: 'http' }, 'MCP SDK debug');
    },
    warn: (...args: unknown[]) => {
      logger.warn({ sdkArgs: args, transport: 'http' }, 'MCP SDK warning');
    },
  };
}

function resolveDisplayHost(host: string): string {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
}

/**
 * Create the configured Fastify application hosting the MCP Streamable HTTP
 * endpoint without starting the listening socket yet.
 */
export function createHttpTransport(options: HttpTransportOptions): {
  app: FastifyInstance;
  closeHandler: () => Promise<void>;
} {
  const { logger, serverOptions } = options;
  const startedAtMs = serverOptions.startedAtMs ?? Date.now();
  const bindingCheck = assertSafeHttpBinding({
    host: options.host,
    apiKey: options.apiKey,
    requireAuthForNonLoopback: options.requireAuthForNonLoopback,
  });

  if (!bindingCheck.isLoopback && !bindingCheck.authEnabled) {
    logger.warn(
      { host: options.host },
      'MCP HTTP server bound to non-loopback host without MCP_HTTP_API_KEY',
    );
  }

  const systemService =
    serverOptions.systemService ?? new SystemService({ logger });
  const dockerService =
    serverOptions.dockerService ?? new DockerService({ logger });
  const logsService =
    serverOptions.logsService ?? new LogsService({ dockerService, logger });
  const healthService =
    serverOptions.healthService ?? new HealthService({ logger });
  const githubService =
    serverOptions.githubService ?? new GitHubService({ logger });
  const permissionService =
    serverOptions.permissionService ??
    new PermissionService({ enableMutations: serverOptions.enableMutations });
  const auditService =
    serverOptions.auditService ?? new AuditService({ logger });

  const fastifyOptions: CreateMcpFastifyAppOptions = {
    host: options.host,
  };
  if (options.allowedHosts !== undefined) {
    fastifyOptions.allowedHosts = options.allowedHosts;
  }
  if (options.allowedOrigins !== undefined) {
    fastifyOptions.allowedOrigins = options.allowedOrigins;
  }

  const app = createMcpFastifyApp(fastifyOptions);

  app.addHook('onRequest', createSecurityHeadersHook());
  app.addHook(
    'onRequest',
    createRateLimitHook({
      maxRequestsPerMinute: options.rateLimitPerMinute ?? 120,
    }),
  );
  if (options.apiKey !== undefined && options.apiKey.trim().length > 0) {
    app.addHook(
      'onRequest',
      createBearerAuthHook({
        apiKey: options.apiKey,
        protectedPath: options.path,
      }),
    );
  }

  const reportError = (error: Error): void => {
    logger.error({ err: error, transport: 'http' }, 'HTTP MCP transport error');
  };

  const mcpHandler = createMcpHandler(
    () =>
      createMcpServer({
        ...serverOptions,
        transport: 'http',
        startedAtMs,
        systemService,
        dockerService,
        logsService,
        healthService,
        githubService,
        permissionService,
        auditService,
      }),
    {
      logger: createSdkLogger(logger),
      onerror: reportError,
    },
  );

  const nodeHandler = toNodeHandler(mcpHandler, {
    onerror: reportError,
  });

  app.setErrorHandler((error, request, reply) => {
    const statusCode =
      typeof (error as { statusCode?: unknown }).statusCode === 'number' &&
      (error as { statusCode: number }).statusCode >= 400 &&
      (error as { statusCode: number }).statusCode < 600
        ? (error as { statusCode: number }).statusCode
        : 500;

    logger.warn(
      { err: error, statusCode, method: request.method, url: request.url },
      'HTTP transport request error',
    );

    if (reply.raw.headersSent) {
      return;
    }

    const message =
      statusCode >= 500
        ? 'Internal server error'
        : error instanceof Error
          ? error.message
          : 'Request error';

    void reply.code(statusCode).send({
      error: {
        statusCode,
        message,
      },
    });
  });

  app.get('/health', async () => ({
    status: 'ok',
    server: SERVER_METADATA.name,
    version: SERVER_METADATA.version,
    transport: 'streamable-http',
  }));

  app.all(options.path, async (request, reply) => {
    reply.hijack();
    try {
      await nodeHandler(
        request.raw as NodeIncomingMessageLike,
        reply.raw,
        request.body,
      );
    } catch (error) {
      logger.error(
        { err: error, method: request.method, url: request.url },
        'Unhandled error in Streamable HTTP handler',
      );
      if (!reply.raw.headersSent && !reply.raw.destroyed) {
        reply.raw.writeHead(500, { 'content-type': 'application/json' });
        reply.raw.end(
          JSON.stringify({
            jsonrpc: '2.0',
            error: { code: -32603, message: 'Internal server error' },
            id: null,
          }),
        );
      }
    }
  });

  return {
    app,
    closeHandler: () => mcpHandler.close(),
  };
}

/**
 * Start the MCP Streamable HTTP server on the configured host, port, and path.
 */
export async function startHttpServer(
  options: HttpTransportOptions,
): Promise<RunningHttpServer> {
  const { app, closeHandler } = createHttpTransport(options);

  try {
    await app.listen({ host: options.host, port: options.port });
  } catch (error) {
    await Promise.allSettled([closeHandler(), app.close()]);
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
  const url = `http://${resolveDisplayHost(boundHost)}:${boundPort}${options.path}`;

  options.logger.info(
    {
      server: SERVER_METADATA.name,
      version: SERVER_METADATA.version,
      transport: 'http',
      url,
      nodeEnv: options.serverOptions.nodeEnv,
      enableMutations: options.serverOptions.enableMutations,
      githubConfigured: options.serverOptions.githubConfigured,
    },
    'MCP Streamable HTTP server started',
  );

  let closePromise: Promise<void> | undefined;

  return {
    app,
    host: boundHost,
    port: boundPort,
    path: options.path,
    url,
    close(): Promise<void> {
      if (closePromise === undefined) {
        closePromise = (async () => {
          const results = await Promise.allSettled([
            closeHandler(),
            app.close(),
          ]);
          const rejected = results.find(
            (result): result is PromiseRejectedResult =>
              result.status === 'rejected',
          );
          if (rejected !== undefined) {
            options.logger.error(
              { err: rejected.reason, transport: 'http' },
              'Error while shutting down HTTP MCP server',
            );
            throw rejected.reason;
          }
          options.logger.info(
            { transport: 'http' },
            'MCP Streamable HTTP server stopped',
          );
        })();
      }
      return closePromise;
    },
  };
}
