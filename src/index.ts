import { startApiServer } from './api/server.js';
import {
  EnvValidationError,
  loadEnv,
  type McpTransport,
} from './config/env.js';
import { startHttpServer } from './mcp/transports/http.js';
import { startStdioServer } from './mcp/transports/stdio.js';
import { AuditService } from './security/audit.js';
import { PermissionService } from './security/permissions.js';
import { DockerService } from './services/docker.service.js';
import { GitHubService } from './services/github.service.js';
import { HealthService } from './services/health.service.js';
import { LogsService } from './services/logs.service.js';
import { SystemService } from './services/system.service.js';
import { createLogger } from './utils/logger.js';

type RunMode = 'mcp' | 'api' | 'both';

function parseCliArgs(argv: ReadonlyArray<string>): {
  transport: McpTransport | undefined;
  mode: RunMode | undefined;
} {
  let transport: McpTransport | undefined;
  let mode: RunMode | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) {
      continue;
    }

    let rawTransport: string | undefined;
    if (arg === '--transport') {
      rawTransport = argv[i + 1];
      if (rawTransport === undefined) {
        throw new Error(
          'Missing value for --transport (expected "stdio" or "http")',
        );
      }
      i++;
    } else if (arg.startsWith('--transport=')) {
      rawTransport = arg.slice('--transport='.length);
    }

    if (rawTransport !== undefined) {
      if (rawTransport === 'stdio' || rawTransport === 'http') {
        transport = rawTransport;
        continue;
      }
      throw new Error(
        `Invalid --transport value "${rawTransport}" (expected "stdio" or "http")`,
      );
    }

    let rawMode: string | undefined;
    if (arg === '--mode') {
      rawMode = argv[i + 1];
      if (rawMode === undefined) {
        throw new Error(
          'Missing value for --mode (expected "mcp", "api", or "both")',
        );
      }
      i++;
    } else if (arg.startsWith('--mode=')) {
      rawMode = arg.slice('--mode='.length);
    }

    if (rawMode !== undefined) {
      if (rawMode === 'mcp' || rawMode === 'api' || rawMode === 'both') {
        mode = rawMode;
        continue;
      }
      throw new Error(
        `Invalid --mode value "${rawMode}" (expected "mcp", "api", or "both")`,
      );
    }
  }

  return { transport, mode };
}

function registerShutdownHandlers(
  close: () => Promise<void>,
  onError: (error: unknown) => void,
  onShutdownStart: (signal: NodeJS.Signals) => void,
): void {
  let shuttingDown = false;

  const handleSignal = (signal: NodeJS.Signals): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    onShutdownStart(signal);

    close().catch((error: unknown) => {
      onError(error);
      process.exitCode = 1;
    });
  };

  process.once('SIGINT', () => handleSignal('SIGINT'));
  process.once('SIGTERM', () => handleSignal('SIGTERM'));
}

async function main(): Promise<void> {
  const cli = parseCliArgs(process.argv.slice(2));
  const env = loadEnv();
  const logger = createLogger({ level: env.LOG_LEVEL });
  const transport: McpTransport = cli.transport ?? env.MCP_TRANSPORT;
  const mode: RunMode =
    cli.mode ?? (env.API_ENABLED && transport === 'http' ? 'both' : 'mcp');

  const systemService = new SystemService({ logger });
  const dockerService = new DockerService({
    dockerHost: env.DOCKER_HOST,
    socketPath: env.DOCKER_SOCKET_PATH,
    timeoutMs: env.DOCKER_TIMEOUT_MS,
    logger,
  });
  const logsService = new LogsService({
    dockerService,
    includeDocker: env.LOG_INCLUDE_DOCKER,
    allowedDirs: env.LOG_ALLOWED_DIRS,
    allowedFiles: env.LOG_ALLOWED_FILES,
    maxFileBytes: env.LOG_MAX_FILE_BYTES,
    timeoutMs: env.LOG_TIMEOUT_MS,
    logger,
  });
  const healthService = new HealthService({
    services: env.HEALTH_SERVICES_JSON,
    defaultTimeoutMs: env.HEALTH_TIMEOUT_MS,
    defaultDegradedThresholdMs: env.HEALTH_DEGRADED_THRESHOLD_MS,
    allowedPorts: env.HEALTH_ALLOWED_PORTS,
    allowPrivateTargets: env.HEALTH_ALLOW_PRIVATE_TARGETS,
    maxRedirects: env.HEALTH_MAX_REDIRECTS,
    checkIntervalMs: env.HEALTH_CHECK_INTERVAL_MS,
    logger,
  });
  const githubService = new GitHubService({
    token: env.GITHUB_TOKEN,
    defaultOwner: env.GITHUB_OWNER,
    apiUrl: env.GITHUB_API_URL,
    timeoutMs: env.GITHUB_TIMEOUT_MS,
    allowUnauthenticated: env.GITHUB_ALLOW_UNAUTHENTICATED,
    allowedOwners: env.GITHUB_ALLOWED_OWNERS,
    logger,
  });
  const permissionService = new PermissionService({
    enableMutations: env.ENABLE_MUTATIONS,
    allowedCategories: env.SECURITY_ALLOWED_CATEGORIES,
    allowedTools: env.SECURITY_ALLOWED_TOOLS,
    deniedTools: env.SECURITY_DENIED_TOOLS,
  });
  const auditService = new AuditService({
    enabled: env.AUDIT_ENABLED,
    maxRecords: env.AUDIT_MAX_RECORDS,
    retentionHours: env.AUDIT_RETENTION_HOURS,
    logFilePath: env.AUDIT_LOG_FILE,
    maxFileBytes: env.AUDIT_MAX_FILE_BYTES,
    logger,
  });

  healthService.startPeriodicChecks();

  const closers: Array<() => Promise<void>> = [];

  if (mode === 'mcp' || mode === 'both') {
    const serverOptions = {
      nodeEnv: env.NODE_ENV,
      enableMutations: env.ENABLE_MUTATIONS,
      githubConfigured: env.GITHUB_TOKEN !== undefined,
      logger,
      startedAtMs: Date.now(),
      systemService,
      dockerService,
      logsService,
      healthService,
      githubService,
      permissionService,
      auditService,
    };

    const mcpServer =
      transport === 'http'
        ? await startHttpServer({
            host: env.MCP_HTTP_HOST,
            port: env.MCP_HTTP_PORT,
            path: env.MCP_HTTP_PATH,
            allowedHosts: env.MCP_HTTP_ALLOWED_HOSTS,
            allowedOrigins: env.MCP_HTTP_ALLOWED_ORIGINS,
            apiKey: env.MCP_HTTP_API_KEY,
            requireAuthForNonLoopback:
              env.SECURITY_REQUIRE_HTTP_AUTH_FOR_NON_LOOPBACK,
            rateLimitPerMinute: env.MCP_HTTP_RATE_LIMIT_PER_MIN,
            serverOptions,
            logger,
          })
        : startStdioServer({
            serverOptions,
            logger,
          });

    closers.push(() => mcpServer.close());
  }

  if (mode === 'api' || mode === 'both') {
    const apiServer = await startApiServer({
      host: env.API_HOST,
      port: env.API_PORT,
      apiKey: env.API_KEY,
      corsOrigins: env.API_CORS_ORIGINS,
      rateLimitPerMinute: env.API_RATE_LIMIT_PER_MIN,
      bodyLimitBytes: env.API_BODY_LIMIT_BYTES,
      requireAuthForNonLoopback: env.SECURITY_REQUIRE_HTTP_AUTH_FOR_NON_LOOPBACK,
      deps: {
        systemService,
        dockerService,
        logsService,
        healthService,
        githubService,
        permissionService,
        auditService,
        logger,
      },
    });
    closers.push(() => apiServer.close());
  }

  registerShutdownHandlers(
    async () => {
      healthService.stopPeriodicChecks();
      await Promise.allSettled(closers.map((closeFn) => closeFn()));
      await auditService.flush();
    },
    (error) => {
      logger.error({ err: error, mode, transport }, 'Error during graceful shutdown');
    },
    (signal) => {
      logger.info({ signal, mode, transport }, 'Received shutdown signal');
    },
  );
}

main().catch((error: unknown) => {
  if (error instanceof EnvValidationError) {
    process.stderr.write(`${error.message}\n`);
  } else {
    const message =
      error instanceof Error ? error.message : 'Unexpected startup error';
    process.stderr.write(`Fatal startup error: ${message}\n`);
  }
  process.exitCode = 1;
});
