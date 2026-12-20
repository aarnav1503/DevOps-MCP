import {
  McpServer,
  type CallToolResult,
  type ServerCapabilities,
} from '@modelcontextprotocol/server';
import type { Logger } from 'pino';
import type { McpTransport, NodeEnv } from '../config/env.js';
import { AuditService } from '../security/audit.js';
import { PermissionService } from '../security/permissions.js';
import { DockerService } from '../services/docker.service.js';
import { GitHubService } from '../services/github.service.js';
import { HealthService } from '../services/health.service.js';
import { LogsService } from '../services/logs.service.js';
import { SystemService } from '../services/system.service.js';
import { formatToolError } from '../utils/errors.js';
import { registerDevOpsPrompts } from './prompts/devops.prompts.js';
import { registerInfrastructureResources } from './resources/infrastructure.resources.js';
import { registerDockerTools } from './tools/docker.tools.js';
import { registerGitHubTools } from './tools/github.tools.js';
import { registerHealthTools } from './tools/health.tools.js';
import { registerLogTools } from './tools/logs.tools.js';
import { registerStatusTools } from './tools/status.tools.js';
import { registerSystemTools } from './tools/system.tools.js';

export const SERVER_METADATA = {
  name: 'devops-mcp',
  version: '1.0.0',
} as const;

export const SERVER_CAPABILITIES: ServerCapabilities = {
  tools: {},
  resources: {},
  prompts: {},
};

export interface CreateMcpServerOptions {
  nodeEnv: NodeEnv;
  transport: McpTransport;
  enableMutations: boolean;
  githubConfigured: boolean;
  logger: Logger;
  startedAtMs?: number;
  systemService?: SystemService;
  dockerService?: DockerService;
  logsService?: LogsService;
  healthService?: HealthService;
  githubService?: GitHubService;
  permissionService?: PermissionService;
  auditService?: AuditService;
}

function extractResultErrorCode(result: unknown): string | null {
  if (typeof result !== 'object' || result === null) {
    return null;
  }
  const maybeResult = result as Partial<CallToolResult>;
  if (maybeResult.isError !== true || !Array.isArray(maybeResult.content)) {
    return null;
  }
  const first = maybeResult.content[0];
  if (first?.type === 'text' && typeof first.text === 'string') {
    try {
      const parsed = JSON.parse(first.text) as { error?: { code?: unknown } };
      if (typeof parsed.error?.code === 'string') {
        return parsed.error.code;
      }
    } catch {
      // Non-JSON text error payload.
    }
  }
  return 'TOOL_ERROR';
}

function installSecurityInterceptor(
  server: McpServer,
  deps: {
    permissionService: PermissionService;
    auditService: AuditService;
    logger: Logger;
    transport: McpTransport;
  },
): void {
  const originalRegisterTool = server.registerTool.bind(server);

  server.registerTool = ((
    name: string,
    config: Parameters<McpServer['registerTool']>[1],
    callback: (...cbArgs: unknown[]) => unknown,
  ) => {
    const wrappedCallback = async (...cbArgs: unknown[]) => {
      const startedMs = Date.now();
      // Tool handlers with inputSchema receive (args, ctx); without inputSchema receive (ctx).
      const hasInputArgs = cbArgs.length >= 2;
      const toolArgs = hasInputArgs ? cbArgs[0] : undefined;
      const ctx = (hasInputArgs ? cbArgs[1] : cbArgs[0]) as
        | { sessionId?: string; mcpReq?: { id?: string | number } }
        | undefined;
      const requestId = ctx?.mcpReq?.id ?? null;
      const sessionId = ctx?.sessionId ?? null;

      const decision = deps.permissionService.evaluateToolCall(name);
      if (!decision.allowed) {
        deps.auditService.record({
          tool: name,
          category: decision.category,
          mode: decision.mode,
          operation: decision.operation,
          outcome: 'denied',
          durationMs: Date.now() - startedMs,
          requestId,
          sessionId,
          transport: deps.transport,
          errorCode: 'PERMISSION_DENIED',
          args: toolArgs,
        });

        return {
          isError: true,
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                error: {
                  code: 'PERMISSION_DENIED',
                  message:
                    decision.reason ?? 'Operation denied by security policy.',
                },
              }),
            },
          ],
        };
      }

      try {
        const result = await callback(...cbArgs);
        const errorCode = extractResultErrorCode(result);
        deps.auditService.record({
          tool: name,
          category: decision.category,
          mode: decision.mode,
          operation: decision.operation,
          outcome: errorCode === null ? 'success' : 'error',
          durationMs: Date.now() - startedMs,
          requestId,
          sessionId,
          transport: deps.transport,
          errorCode,
          args: toolArgs,
        });
        return result;
      } catch (error) {
        const formatted = formatToolError(error, deps.logger, name);
        deps.auditService.record({
          tool: name,
          category: decision.category,
          mode: decision.mode,
          operation: decision.operation,
          outcome: 'error',
          durationMs: Date.now() - startedMs,
          requestId,
          sessionId,
          transport: deps.transport,
          errorCode: extractResultErrorCode(formatted),
          args: toolArgs,
        });
        return formatted;
      }
    };

    return (originalRegisterTool as (...args: unknown[]) => unknown)(
      name,
      config,
      wrappedCallback,
    );
  }) as McpServer['registerTool'];

  const originalRegisterResource = server.registerResource.bind(server);
  server.registerResource = ((
    name: string,
    uriOrTemplate: Parameters<McpServer['registerResource']>[1],
    config: Parameters<McpServer['registerResource']>[2],
    readCallback: (...cbArgs: unknown[]) => unknown,
  ) => {
    const wrappedRead = async (...cbArgs: unknown[]) => {
      const startedMs = Date.now();
      const uriObj = cbArgs[0] as URL | undefined;
      const ctx = cbArgs[cbArgs.length - 1] as
        | { sessionId?: string; mcpReq?: { id?: string | number } }
        | undefined;
      const requestId = ctx?.mcpReq?.id ?? null;
      const sessionId = ctx?.sessionId ?? null;
      const target = uriObj instanceof URL ? uriObj.href : String(uriOrTemplate);

      const decision = deps.permissionService.evaluateResourceRead(name);
      if (!decision.allowed) {
        deps.auditService.record({
          tool: `resource:${name}`,
          category: decision.category,
          mode: decision.mode,
          operation: decision.operation,
          target,
          outcome: 'denied',
          durationMs: Date.now() - startedMs,
          requestId,
          sessionId,
          transport: deps.transport,
          errorCode: 'PERMISSION_DENIED',
        });
        throw new Error(
          decision.reason ?? 'Resource access denied by security policy.',
        );
      }

      try {
        const result = await readCallback(...cbArgs);
        deps.auditService.record({
          tool: `resource:${name}`,
          category: decision.category,
          mode: decision.mode,
          operation: decision.operation,
          target,
          outcome: 'success',
          durationMs: Date.now() - startedMs,
          requestId,
          sessionId,
          transport: deps.transport,
        });
        return result;
      } catch (error) {
        deps.auditService.record({
          tool: `resource:${name}`,
          category: decision.category,
          mode: decision.mode,
          operation: decision.operation,
          target,
          outcome: 'error',
          durationMs: Date.now() - startedMs,
          requestId,
          sessionId,
          transport: deps.transport,
          errorCode: 'RESOURCE_ERROR',
        });
        throw error;
      }
    };

    return (originalRegisterResource as (...args: unknown[]) => unknown)(
      name,
      uriOrTemplate,
      config,
      wrappedRead,
    );
  }) as McpServer['registerResource'];

  const originalRegisterPrompt = server.registerPrompt.bind(server);
  server.registerPrompt = ((
    name: string,
    config: Parameters<McpServer['registerPrompt']>[1],
    callback: (...cbArgs: unknown[]) => unknown,
  ) => {
    const wrappedPrompt = async (...cbArgs: unknown[]) => {
      const startedMs = Date.now();
      const hasInputArgs = cbArgs.length >= 2;
      const promptArgs = hasInputArgs ? cbArgs[0] : undefined;
      const ctx = (hasInputArgs ? cbArgs[1] : cbArgs[0]) as
        | { sessionId?: string; mcpReq?: { id?: string | number } }
        | undefined;
      const requestId = ctx?.mcpReq?.id ?? null;
      const sessionId = ctx?.sessionId ?? null;

      const decision = deps.permissionService.evaluatePromptGet(name);
      if (!decision.allowed) {
        deps.auditService.record({
          tool: `prompt:${name}`,
          category: decision.category,
          mode: decision.mode,
          operation: decision.operation,
          outcome: 'denied',
          durationMs: Date.now() - startedMs,
          requestId,
          sessionId,
          transport: deps.transport,
          errorCode: 'PERMISSION_DENIED',
          args: promptArgs,
        });
        throw new Error(
          decision.reason ?? 'Prompt access denied by security policy.',
        );
      }

      try {
        const result = await callback(...cbArgs);
        deps.auditService.record({
          tool: `prompt:${name}`,
          category: decision.category,
          mode: decision.mode,
          operation: decision.operation,
          outcome: 'success',
          durationMs: Date.now() - startedMs,
          requestId,
          sessionId,
          transport: deps.transport,
          args: promptArgs,
        });
        return result;
      } catch (error) {
        deps.auditService.record({
          tool: `prompt:${name}`,
          category: decision.category,
          mode: decision.mode,
          operation: decision.operation,
          outcome: 'error',
          durationMs: Date.now() - startedMs,
          requestId,
          sessionId,
          transport: deps.transport,
          errorCode: 'PROMPT_ERROR',
          args: promptArgs,
        });
        throw error;
      }
    };

    return (originalRegisterPrompt as (...args: unknown[]) => unknown)(
      name,
      config,
      wrappedPrompt,
    );
  }) as McpServer['registerPrompt'];
}

/**
 * Create a fresh MCP Server instance configured with metadata, capabilities,
 * centralized permission enforcement, audit logging, and registered tools.
 *
 * A factory pattern is used so both `serveStdio` and `createMcpHandler`
 * (official MCP SDK v2 entry points) construct isolated instances per
 * connection/request from one shared definition while sharing service caches
 * and audit history.
 */
export function createMcpServer(options: CreateMcpServerOptions): McpServer {
  const server = new McpServer(
    {
      name: SERVER_METADATA.name,
      version: SERVER_METADATA.version,
    },
    {
      capabilities: SERVER_CAPABILITIES,
    },
  );

  const systemService =
    options.systemService ?? new SystemService({ logger: options.logger });
  const dockerService =
    options.dockerService ?? new DockerService({ logger: options.logger });
  const logsService =
    options.logsService ??
    new LogsService({ dockerService, logger: options.logger });
  const healthService =
    options.healthService ?? new HealthService({ logger: options.logger });
  const githubService =
    options.githubService ?? new GitHubService({ logger: options.logger });
  const permissionService =
    options.permissionService ??
    new PermissionService({ enableMutations: options.enableMutations });
  const auditService =
    options.auditService ?? new AuditService({ logger: options.logger });

  installSecurityInterceptor(server, {
    permissionService,
    auditService,
    logger: options.logger,
    transport: options.transport,
  });

  registerStatusTools(server, {
    serverName: SERVER_METADATA.name,
    serverVersion: SERVER_METADATA.version,
    nodeEnv: options.nodeEnv,
    transport: options.transport,
    enableMutations: options.enableMutations,
    githubConfigured: options.githubConfigured,
    startedAtMs: options.startedAtMs ?? Date.now(),
    logger: options.logger,
    capabilities: {
      tools: SERVER_CAPABILITIES.tools !== undefined,
    },
  });

  registerSystemTools(server, systemService, options.logger);
  registerDockerTools(server, dockerService, options.logger);
  registerLogTools(server, logsService, options.logger);
  registerHealthTools(server, healthService, options.logger);
  registerGitHubTools(server, githubService, options.logger);

  registerInfrastructureResources(server, {
    systemService,
    dockerService,
    healthService,
    logsService,
    githubService,
    auditService,
    permissionService,
    logger: options.logger,
  });

  registerDevOpsPrompts(server);

  return server;
}
