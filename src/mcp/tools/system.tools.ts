import type { McpServer } from '@modelcontextprotocol/server';
import type { Logger } from 'pino';
import { z } from 'zod';
import {
  DEFAULT_PROCESS_LIMIT,
  MAX_PROCESS_LIMIT,
  MAX_PROCESS_OFFSET,
  type SystemService,
} from '../../services/system.service.js';
import { formatToolError } from '../../utils/errors.js';

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const emptyInputSchema = z.object({}).strict();

const cpuInfoOutputSchema = z.object({
  usagePercent: z.number().min(0).max(100).nullable(),
  cores: z.object({
    logical: z.number().int().positive().nullable(),
    physical: z.number().int().positive().nullable(),
  }),
  manufacturer: z.string().nullable(),
  model: z.string().nullable(),
  speedGhz: z.object({
    current: z.number().positive().nullable(),
    base: z.number().positive().nullable(),
    max: z.number().positive().nullable(),
  }),
  timestamp: z.string(),
});

const memoryInfoOutputSchema = z.object({
  totalBytes: z.number().nonnegative().nullable(),
  usedBytes: z.number().nonnegative().nullable(),
  availableBytes: z.number().nonnegative().nullable(),
  usagePercent: z.number().min(0).max(100).nullable(),
  timestamp: z.string(),
});

const diskFilesystemSchema = z.object({
  fs: z.string(),
  type: z.string().nullable(),
  mount: z.string(),
  totalBytes: z.number().nonnegative(),
  usedBytes: z.number().nonnegative(),
  availableBytes: z.number().nonnegative(),
  usagePercent: z.number().min(0).max(100).nullable(),
});

const diskInfoOutputSchema = z.object({
  filesystems: z.array(diskFilesystemSchema),
  totals: z.object({
    totalBytes: z.number().nonnegative(),
    usedBytes: z.number().nonnegative(),
    availableBytes: z.number().nonnegative(),
    usagePercent: z.number().min(0).max(100).nullable(),
  }),
  timestamp: z.string(),
});

const systemInfoOutputSchema = z.object({
  os: z.object({
    distro: z.string().nullable(),
    release: z.string().nullable(),
    codename: z.string().nullable(),
    kernel: z.string().nullable(),
  }),
  hostname: z.string().nullable(),
  platform: z.string().nullable(),
  architecture: z.string().nullable(),
  uptimeSeconds: z.number().int().nonnegative().nullable(),
  timezone: z.string().nullable(),
  timestamp: z.string(),
});

const systemMetricsOutputSchema = z.object({
  partial: z.boolean(),
  cpu: cpuInfoOutputSchema.nullable(),
  memory: memoryInfoOutputSchema.nullable(),
  disk: diskInfoOutputSchema.nullable(),
  system: systemInfoOutputSchema.nullable(),
  errors: z.record(z.string(), z.string()),
  timestamp: z.string(),
});

const listProcessesInputSchema = z
  .object({
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_PROCESS_LIMIT)
      .optional()
      .describe(
        `Maximum number of processes to return (1–${MAX_PROCESS_LIMIT}, default ${DEFAULT_PROCESS_LIMIT})`,
      ),
    offset: z
      .number()
      .int()
      .min(0)
      .max(MAX_PROCESS_OFFSET)
      .optional()
      .describe(`Pagination offset (0–${MAX_PROCESS_OFFSET}, default 0)`),
    sortBy: z
      .enum(['cpu', 'memory', 'pid', 'name'])
      .optional()
      .describe('Field to sort processes by (default "cpu")'),
    sortOrder: z
      .enum(['asc', 'desc'])
      .optional()
      .describe('Sort direction (default "desc")'),
    filter: z
      .string()
      .trim()
      .max(100)
      .optional()
      .describe('Optional case-insensitive substring filter on process name'),
  })
  .strict();

const processInfoSchema = z.object({
  pid: z.number().int().nonnegative(),
  parentPid: z.number().int().nonnegative().nullable(),
  name: z.string(),
  cpuPercent: z.number().nonnegative().nullable(),
  memoryPercent: z.number().min(0).max(100).nullable(),
  memoryBytes: z.number().nonnegative().nullable(),
  state: z.string().nullable(),
});

const listProcessesOutputSchema = z.object({
  processes: z.array(processInfoSchema),
  pagination: z.object({
    total: z.number().int().nonnegative(),
    limit: z.number().int().positive(),
    offset: z.number().int().nonnegative(),
    returned: z.number().int().nonnegative(),
    hasMore: z.boolean(),
  }),
  summary: z.object({
    all: z.number().int().nonnegative(),
    running: z.number().int().nonnegative(),
    blocked: z.number().int().nonnegative(),
    sleeping: z.number().int().nonnegative(),
    unknown: z.number().int().nonnegative(),
  }),
  timestamp: z.string(),
});

function toToolResult<T extends object>(payload: T) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
    structuredContent: payload as unknown as Record<string, unknown>,
  };
}

export function registerSystemTools(
  server: McpServer,
  systemService: SystemService,
  logger: Logger,
): void {
  server.registerTool(
    'get_system_metrics',
    {
      title: 'Get System Metrics',
      description:
        'Returns a combined snapshot of CPU, memory, disk, and host system information. Partial results are returned if an individual metric source fails.',
      inputSchema: emptyInputSchema,
      outputSchema: systemMetricsOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async () => {
      try {
        const snapshot = await systemService.getSystemMetrics();
        return toToolResult(snapshot);
      } catch (error) {
        return formatToolError(error, logger, 'get_system_metrics');
      }
    },
  );

  server.registerTool(
    'get_cpu_info',
    {
      title: 'Get CPU Info',
      description:
        'Returns CPU usage percentage, logical and physical core counts, manufacturer, model, and clock speed in GHz where available.',
      inputSchema: emptyInputSchema,
      outputSchema: cpuInfoOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async () => {
      try {
        const info = await systemService.getCpuInfo();
        return toToolResult(info);
      } catch (error) {
        return formatToolError(error, logger, 'get_cpu_info');
      }
    },
  );

  server.registerTool(
    'get_memory_info',
    {
      title: 'Get Memory Info',
      description:
        'Returns total, used, and available RAM in bytes plus memory usage percentage.',
      inputSchema: emptyInputSchema,
      outputSchema: memoryInfoOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async () => {
      try {
        const info = await systemService.getMemoryInfo();
        return toToolResult(info);
      } catch (error) {
        return formatToolError(error, logger, 'get_memory_info');
      }
    },
  );

  server.registerTool(
    'get_disk_info',
    {
      title: 'Get Disk Info',
      description:
        'Returns disk usage in bytes and percentage per mounted filesystem (Windows and Linux) along with aggregate totals.',
      inputSchema: emptyInputSchema,
      outputSchema: diskInfoOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async () => {
      try {
        const info = await systemService.getDiskInfo();
        return toToolResult(info);
      } catch (error) {
        return formatToolError(error, logger, 'get_disk_info');
      }
    },
  );

  server.registerTool(
    'get_system_info',
    {
      title: 'Get System Info',
      description:
        'Returns operating system details, hostname, platform, architecture, uptime in seconds, and timezone.',
      inputSchema: emptyInputSchema,
      outputSchema: systemInfoOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async () => {
      try {
        const info = await systemService.getSystemInfo();
        return toToolResult(info);
      } catch (error) {
        return formatToolError(error, logger, 'get_system_info');
      }
    },
  );

  server.registerTool(
    'list_processes',
    {
      title: 'List Processes',
      description:
        'Lists running host processes (PID, name, CPU%, memory%, RSS bytes, state) with safe pagination, sorting, and name substring filtering. Command-line arguments are omitted to avoid exposing secrets.',
      inputSchema: listProcessesInputSchema,
      outputSchema: listProcessesOutputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await systemService.listProcesses(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'list_processes');
      }
    },
  );
}
