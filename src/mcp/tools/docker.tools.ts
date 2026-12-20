import type { McpServer } from '@modelcontextprotocol/server';
import type { Logger } from 'pino';
import { z } from 'zod';
import {
  DEFAULT_CONTAINER_LIMIT,
  DEFAULT_LOG_MAX_BYTES,
  DEFAULT_LOG_TAIL,
  MAX_CONTAINER_LIMIT,
  MAX_CONTAINER_OFFSET,
  MAX_LOG_MAX_BYTES,
  MAX_LOG_TAIL,
  MIN_LOG_MAX_BYTES,
  type DockerService,
} from '../../services/docker.service.js';
import { formatToolError } from '../../utils/errors.js';

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const containerIdSchema = z
  .string()
  .trim()
  .regex(
    /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/,
    'Container ID or name must contain only alphanumeric characters, ".", "_", or "-"',
  )
  .refine((val) => !val.includes('..'), 'Container identifier must not contain ".."')
  .describe('Container ID or name');

const listContainersInputSchema = z
  .object({
    status: z
      .enum([
        'all',
        'running',
        'exited',
        'paused',
        'created',
        'restarting',
        'dead',
      ])
      .optional()
      .describe('Filter containers by lifecycle state (default "all")'),
    nameFilter: z
      .string()
      .trim()
      .max(100)
      .optional()
      .describe('Optional case-insensitive substring filter on container name'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_CONTAINER_LIMIT)
      .optional()
      .describe(
        `Maximum number of containers to return (1–${MAX_CONTAINER_LIMIT}, default ${DEFAULT_CONTAINER_LIMIT})`,
      ),
    offset: z
      .number()
      .int()
      .min(0)
      .max(MAX_CONTAINER_OFFSET)
      .optional()
      .describe(`Pagination offset (0–${MAX_CONTAINER_OFFSET}, default 0)`),
  })
  .strict();

const listContainersOutputSchema = z.object({
  containers: z.array(
    z.object({
      id: z.string(),
      shortId: z.string(),
      name: z.string(),
      image: z.string(),
      state: z.string(),
      status: z.string(),
      createdAt: z.string().nullable(),
      ports: z.array(
        z.object({
          privatePort: z.number().int(),
          publicPort: z.number().int().nullable(),
          type: z.string(),
        }),
      ),
    }),
  ),
  pagination: z.object({
    total: z.number().int().nonnegative(),
    limit: z.number().int().positive(),
    offset: z.number().int().nonnegative(),
    returned: z.number().int().nonnegative(),
    hasMore: z.boolean(),
  }),
  timestamp: z.string(),
});

const inspectContainerInputSchema = z
  .object({
    containerId: containerIdSchema,
  })
  .strict();

const inspectContainerOutputSchema = z.object({
  id: z.string(),
  shortId: z.string(),
  name: z.string(),
  image: z.string(),
  createdAt: z.string().nullable(),
  platform: z.string().nullable(),
  state: z.object({
    status: z.string().nullable(),
    running: z.boolean(),
    paused: z.boolean(),
    restarting: z.boolean(),
    oomKilled: z.boolean(),
    exitCode: z.number().int().nullable(),
    startedAt: z.string().nullable(),
    finishedAt: z.string().nullable(),
    restartCount: z.number().int().nonnegative(),
    healthStatus: z.string().nullable(),
  }),
  config: z.object({
    hostname: z.string().nullable(),
    user: z.string().nullable(),
    tty: z.boolean(),
    restartPolicy: z.object({
      name: z.string().nullable(),
      maximumRetryCount: z.number().int().nonnegative().nullable(),
    }),
    labels: z.record(z.string(), z.string()),
    envRedacted: z.literal(true),
    sensitiveFieldsOmitted: z.array(z.string()),
  }),
  network: z.object({
    networkMode: z.string().nullable(),
    ports: z.record(z.string(), z.array(z.object({ hostPort: z.string() }))),
    networks: z.record(
      z.string(),
      z.object({
        ipAddress: z.string().nullable(),
        gateway: z.string().nullable(),
        aliases: z.array(z.string()),
      }),
    ),
  }),
  resources: z.object({
    memoryLimitBytes: z.number().positive().nullable(),
    memoryReservationBytes: z.number().positive().nullable(),
    cpuQuota: z.number().positive().nullable(),
    cpuPeriod: z.number().positive().nullable(),
    cpuShares: z.number().positive().nullable(),
    nanoCpus: z.number().positive().nullable(),
    pidsLimit: z.number().positive().nullable(),
  }),
  mounts: z.array(
    z.object({
      type: z.string().nullable(),
      destination: z.string(),
      readOnly: z.boolean(),
    }),
  ),
  timestamp: z.string(),
});

const getContainerLogsInputSchema = z
  .object({
    containerId: containerIdSchema,
    stream: z
      .enum(['both', 'stdout', 'stderr'])
      .optional()
      .describe('Which log streams to retrieve (default "both")'),
    tail: z
      .number()
      .int()
      .min(1)
      .max(MAX_LOG_TAIL)
      .optional()
      .describe(
        `Number of recent lines to request (1–${MAX_LOG_TAIL}, default ${DEFAULT_LOG_TAIL})`,
      ),
    timestamps: z
      .boolean()
      .optional()
      .describe('Include RFC3339 timestamps (default true)'),
    sinceSeconds: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('Optional Unix timestamp in seconds to fetch logs since'),
    maxBytes: z
      .number()
      .int()
      .min(MIN_LOG_MAX_BYTES)
      .max(MAX_LOG_MAX_BYTES)
      .optional()
      .describe(
        `Maximum returned log size in bytes (${MIN_LOG_MAX_BYTES}–${MAX_LOG_MAX_BYTES}, default ${DEFAULT_LOG_MAX_BYTES})`,
      ),
  })
  .strict();

const getContainerLogsOutputSchema = z.object({
  containerId: z.string(),
  stream: z.enum(['both', 'stdout', 'stderr']),
  timestamps: z.boolean(),
  tail: z.number().int().positive(),
  maxBytes: z.number().int().positive(),
  bytesReturned: z.number().int().nonnegative(),
  truncated: z.boolean(),
  lineCount: z.number().int().nonnegative(),
  entries: z.array(
    z.object({
      stream: z.enum(['stdout', 'stderr']),
      timestamp: z.string().nullable(),
      message: z.string(),
    }),
  ),
  timestamp: z.string(),
});

const getContainerStatsInputSchema = z
  .object({
    containerId: containerIdSchema,
  })
  .strict();

const getContainerStatsOutputSchema = z.object({
  containerId: z.string(),
  cpu: z.object({
    usagePercent: z.number().nonnegative().nullable(),
    onlineCpus: z.number().int().positive().nullable(),
    containerDelta: z.number().nonnegative().nullable(),
    systemDelta: z.number().nonnegative().nullable(),
  }),
  memory: z.object({
    usageBytes: z.number().nonnegative().nullable(),
    limitBytes: z.number().positive().nullable(),
    cacheBytes: z.number().nonnegative().nullable(),
    usagePercent: z.number().min(0).max(100).nullable(),
  }),
  network: z.object({
    rxBytes: z.number().nonnegative(),
    txBytes: z.number().nonnegative(),
    interfaces: z.record(
      z.string(),
      z.object({
        rxBytes: z.number().nonnegative(),
        txBytes: z.number().nonnegative(),
      }),
    ),
  }),
  blockIo: z.object({
    readBytes: z.number().nonnegative(),
    writeBytes: z.number().nonnegative(),
  }),
  pids: z.object({
    current: z.number().int().nonnegative().nullable(),
    limit: z.number().int().positive().nullable(),
  }),
  readAt: z.string().nullable(),
  timestamp: z.string(),
});

function toToolResult<T extends object>(payload: T) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
    structuredContent: payload as unknown as Record<string, unknown>,
  };
}

export function registerDockerTools(
  server: McpServer,
  dockerService: DockerService,
  logger: Logger,
): void {
  server.registerTool(
    'list_containers',
    {
      title: 'List Docker Containers',
      description:
        'Lists running and stopped Docker containers with optional status filtering, name substring filtering, and pagination.',
      inputSchema: listContainersInputSchema,
      outputSchema: listContainersOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await dockerService.listContainers(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'list_containers');
      }
    },
  );

  server.registerTool(
    'inspect_container',
    {
      title: 'Inspect Docker Container',
      description:
        'Inspects a Docker container by ID or name and returns structured state, networking, and resource limits. Environment variables, command lines, and host mount sources are intentionally omitted for safety.',
      inputSchema: inspectContainerInputSchema,
      outputSchema: inspectContainerOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await dockerService.inspectContainer(args.containerId);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'inspect_container');
      }
    },
  );

  server.registerTool(
    'get_container_logs',
    {
      title: 'Get Docker Container Logs',
      description:
        'Retrieves bounded stdout/stderr logs for a Docker container with tail limits, optional timestamps, and byte-size truncation.',
      inputSchema: getContainerLogsInputSchema,
      outputSchema: getContainerLogsOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await dockerService.getContainerLogs(args.containerId, {
          stream: args.stream,
          tail: args.tail,
          timestamps: args.timestamps,
          sinceSeconds: args.sinceSeconds,
          maxBytes: args.maxBytes,
        });
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'get_container_logs');
      }
    },
  );

  server.registerTool(
    'get_container_stats',
    {
      title: 'Get Docker Container Stats',
      description:
        'Retrieves a single-shot snapshot of CPU usage, memory usage/limit, network I/O, block I/O, and PID counts for a Docker container.',
      inputSchema: getContainerStatsInputSchema,
      outputSchema: getContainerStatsOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await dockerService.getContainerStats(args.containerId);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'get_container_stats');
      }
    },
  );
}
