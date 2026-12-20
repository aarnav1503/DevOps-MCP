import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  executeApiOperation,
  parseOrThrow,
  type ApiDeps,
} from '../http-helpers.js';

const auditEventsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).optional(),
    tool: z.string().trim().min(1).max(128).optional(),
    outcome: z.enum(['success', 'denied', 'error']).optional(),
    since: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine((val) => !Number.isNaN(Date.parse(val)), 'Must be an ISO-8601 timestamp')
      .optional(),
  })
  .strict();

export async function registerAuditRoutes(
  app: FastifyInstance,
  deps: ApiDeps,
): Promise<void> {
  app.get('/events', (request, reply) => {
    const query = parseOrThrow(auditEventsQuerySchema, request.query, 'query');
    return executeApiOperation(
      deps,
      request,
      reply,
      { category: 'status', operation: 'audit.events', args: query },
      async () => {
        const records = deps.auditService.getRecent(query);
        return {
          count: records.length,
          records,
          timestamp: new Date().toISOString(),
        };
      },
    );
  });

  app.get('/policy', (request, reply) =>
    executeApiOperation(
      deps,
      request,
      reply,
      { category: 'status', operation: 'audit.policy' },
      async () => ({
        policy: deps.permissionService.describePolicy(),
        timestamp: new Date().toISOString(),
      }),
    ),
  );
}
