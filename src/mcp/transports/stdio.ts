import type { Transport } from '@modelcontextprotocol/server';
import {
  serveStdio,
  type ServeStdioOptions,
} from '@modelcontextprotocol/server/stdio';
import type { Logger } from 'pino';
import { AuditService } from '../../security/audit.js';
import { PermissionService } from '../../security/permissions.js';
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

export interface StartStdioTransportOptions {
  serverOptions: Omit<CreateMcpServerOptions, 'transport'>;
  logger: Logger;
  /** Optional custom transport (primarily for testing). */
  transport?: Transport;
}

export interface RunningStdioServer {
  close(): Promise<void>;
}

/**
 * Start the MCP server over STDIO using the official SDK v2 `serveStdio`
 * helper. All logs are routed strictly to stderr via Pino so stdout stays
 * dedicated to MCP protocol messages.
 */
export function startStdioServer(
  options: StartStdioTransportOptions,
): RunningStdioServer {
  const { logger, serverOptions } = options;
  const startedAtMs = serverOptions.startedAtMs ?? Date.now();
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

  const stdioOptions: ServeStdioOptions = {
    onerror: (error) => {
      logger.error({ err: error, transport: 'stdio' }, 'STDIO transport error');
    },
  };

  if (options.transport !== undefined) {
    stdioOptions.transport = options.transport;
  }

  const handle = serveStdio(
    () =>
      createMcpServer({
        ...serverOptions,
        transport: 'stdio',
        startedAtMs,
        systemService,
        dockerService,
        logsService,
        healthService,
        githubService,
        permissionService,
        auditService,
      }),
    stdioOptions,
  );

  logger.info(
    {
      server: SERVER_METADATA.name,
      version: SERVER_METADATA.version,
      transport: 'stdio',
      nodeEnv: serverOptions.nodeEnv,
      enableMutations: serverOptions.enableMutations,
      githubConfigured: serverOptions.githubConfigured,
    },
    'MCP STDIO server started',
  );

  let closePromise: Promise<void> | undefined;

  return {
    close(): Promise<void> {
      if (closePromise === undefined) {
        closePromise = handle.close().then(() => {
          logger.info({ transport: 'stdio' }, 'MCP STDIO server stopped');
        });
      }
      return closePromise;
    },
  };
}
