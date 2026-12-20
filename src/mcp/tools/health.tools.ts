import type { McpServer } from '@modelcontextprotocol/server';
import type { Logger } from 'pino';
import { z } from 'zod';
import type { HealthService } from '../../services/health.service.js';
import { formatToolError } from '../../utils/errors.js';

const READ_ONLY_NETWORK_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

const READ_ONLY_LOCAL_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const healthStateSchema = z.enum(['healthy', 'degraded', 'unhealthy', 'unknown']);

const failureReasonSchema = z.enum([
  'timeout',
  'connection_failed',
  'dns_failed',
  'unexpected_status',
  'ssrf_blocked',
  'invalid_url',
  'too_many_redirects',
  'invalid_redirect',
  'disabled',
]);

const serviceNameSchema = z
  .string()
  .trim()
  .regex(
    /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/,
    'Service name must be a configured identifier (not a URL)',
  )
  .describe('Name of a configured monitored service (arbitrary URLs are rejected)');

const checkServiceHealthInputSchema = z
  .object({
    service: serviceNameSchema,
  })
  .strict();

const checkServiceHealthOutputSchema = z.object({
  service: z.string(),
  urlAlias: z.string(),
  available: z.boolean(),
  state: z.enum(['healthy', 'degraded', 'unhealthy']),
  statusCode: z.number().int().nullable(),
  responseTimeMs: z.number().nonnegative(),
  expectedStatuses: z.array(z.number().int()),
  redirectCount: z.number().int().nonnegative(),
  consecutiveFailures: z.number().int().nonnegative(),
  failureReason: failureReasonSchema.nullable(),
  message: z.string(),
  checkedAt: z.string(),
});

const listMonitoredServicesInputSchema = z
  .object({
    includeDisabled: z
      .boolean()
      .optional()
      .describe('Include disabled services in the response (default true)'),
  })
  .strict();

const listMonitoredServicesOutputSchema = z.object({
  services: z.array(
    z.object({
      name: z.string(),
      urlAlias: z.string(),
      enabled: z.boolean(),
      expectedStatuses: z.array(z.number().int()),
      timeoutMs: z.number().int().positive(),
      degradedThresholdMs: z.number().int().positive(),
      latestState: healthStateSchema,
      lastCheckedAt: z.string().nullable(),
      lastStatusCode: z.number().int().nullable(),
      lastResponseTimeMs: z.number().nonnegative().nullable(),
      consecutiveFailures: z.number().int().nonnegative(),
    }),
  ),
  timestamp: z.string(),
});

const getServiceHealthSummaryInputSchema = z
  .object({
    checkNow: z
      .boolean()
      .optional()
      .describe('Run live checks on all enabled services before summarizing (default false)'),
  })
  .strict();

const getServiceHealthSummaryOutputSchema = z.object({
  total: z.number().int().nonnegative(),
  enabled: z.number().int().nonnegative(),
  disabled: z.number().int().nonnegative(),
  healthy: z.number().int().nonnegative(),
  degraded: z.number().int().nonnegative(),
  unhealthy: z.number().int().nonnegative(),
  unknown: z.number().int().nonnegative(),
  overallState: healthStateSchema,
  recentFailures: z.array(
    z.object({
      service: z.string(),
      urlAlias: z.string(),
      state: z.literal('unhealthy'),
      statusCode: z.number().int().nullable(),
      responseTimeMs: z.number().nonnegative(),
      failureReason: failureReasonSchema,
      message: z.string(),
      consecutiveFailures: z.number().int().nonnegative(),
      checkedAt: z.string(),
    }),
  ),
  timestamp: z.string(),
});

function toToolResult<T extends object>(payload: T) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
    structuredContent: payload as unknown as Record<string, unknown>,
  };
}

export function registerHealthTools(
  server: McpServer,
  healthService: HealthService,
  logger: Logger,
): void {
  server.registerTool(
    'check_service_health',
    {
      title: 'Check Service Health',
      description:
        'Runs an SSRF-protected HTTP/HTTPS health check against an explicitly configured monitored service and returns availability, status code, response time, health state, and consecutive failure count.',
      inputSchema: checkServiceHealthInputSchema,
      outputSchema: checkServiceHealthOutputSchema,
      annotations: READ_ONLY_NETWORK_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await healthService.checkServiceHealth(args.service);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'check_service_health');
      }
    },
  );

  server.registerTool(
    'list_monitored_services',
    {
      title: 'List Monitored Services',
      description:
        'Lists configured health-check services with safe URL aliases, enabled flags, and latest recorded health states. Sensitive headers and query parameters are never exposed.',
      inputSchema: listMonitoredServicesInputSchema,
      outputSchema: listMonitoredServicesOutputSchema,
      annotations: READ_ONLY_LOCAL_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = healthService.listServices({
          includeDisabled: args.includeDisabled,
        });
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'list_monitored_services');
      }
    },
  );

  server.registerTool(
    'get_service_health_summary',
    {
      title: 'Get Service Health Summary',
      description:
        'Returns aggregate counts of healthy, degraded, unhealthy, unknown, and disabled monitored services along with recent failure records.',
      inputSchema: getServiceHealthSummaryInputSchema,
      outputSchema: getServiceHealthSummaryOutputSchema,
      annotations: READ_ONLY_NETWORK_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await healthService.getSummary({
          checkNow: args.checkNow,
        });
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'get_service_health_summary');
      }
    },
  );
}
