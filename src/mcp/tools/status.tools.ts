import type { McpServer } from '@modelcontextprotocol/server';
import type { Logger } from 'pino';
import { z } from 'zod';
import type { McpTransport, NodeEnv } from '../../config/env.js';
import { formatToolError } from '../../utils/errors.js';

export interface StatusToolContext {
  serverName: string;
  serverVersion: string;
  nodeEnv: NodeEnv;
  transport: McpTransport;
  enableMutations: boolean;
  githubConfigured: boolean;
  startedAtMs: number;
  logger: Logger;
  capabilities: {
    tools: boolean;
  };
}

const getServerStatusInputSchema = z
  .object({
    includeCapabilities: z
      .boolean()
      .optional()
      .describe('Include advertised server capability flags in the response'),
  })
  .strict();

const getServerStatusOutputSchema = z.object({
  status: z.literal('ok'),
  server: z.object({
    name: z.string(),
    version: z.string(),
  }),
  environment: z.enum(['development', 'test', 'production']),
  transport: z.enum(['stdio', 'http']),
  uptimeSeconds: z.number().nonnegative(),
  mutationsEnabled: z.boolean(),
  githubConfigured: z.boolean(),
  timestamp: z.string(),
  capabilities: z
    .object({
      tools: z.boolean(),
    })
    .optional(),
});

export function registerStatusTools(
  server: McpServer,
  context: StatusToolContext,
): void {
  server.registerTool(
    'get_server_status',
    {
      title: 'Get Server Status',
      description:
        'Returns basic DevOps MCP server health, version, transport, uptime, and safe non-secret configuration flags.',
      inputSchema: getServerStatusInputSchema,
      outputSchema: getServerStatusOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      try {
        const uptimeSeconds = Math.max(
          0,
          Math.floor((Date.now() - context.startedAtMs) / 1000),
        );

        const payload: z.infer<typeof getServerStatusOutputSchema> = {
          status: 'ok',
          server: {
            name: context.serverName,
            version: context.serverVersion,
          },
          environment: context.nodeEnv,
          transport: context.transport,
          uptimeSeconds,
          mutationsEnabled: context.enableMutations,
          githubConfigured: context.githubConfigured,
          timestamp: new Date().toISOString(),
          ...(args.includeCapabilities === true
            ? { capabilities: { tools: context.capabilities.tools } }
            : {}),
        };

        return {
          content: [{ type: 'text', text: JSON.stringify(payload) }],
          structuredContent: payload,
        };
      } catch (error) {
        return formatToolError(error, context.logger, 'get_server_status');
      }
    },
  );
}
