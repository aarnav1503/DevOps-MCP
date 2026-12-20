import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  coerceOptionalBoolean,
  executeApiOperation,
  parseOrThrow,
  type ApiDeps,
} from '../http-helpers.js';

const serviceParamsSchema = z
  .object({
    service: z
      .string()
      .trim()
      .regex(
        /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/,
        'Service name must be a configured identifier',
      ),
  })
  .strict();

const listQuerySchema = z
  .object({
    includeDisabled: z.string().optional(),
  })
  .strict();

const summaryQuerySchema = z
  .object({
    checkNow: z.string().optional(),
  })
  .strict();

export async function registerHealthRoutes(
  app: FastifyInstance,
  deps: ApiDeps,
): Promise<void> {
  // Unauthenticated backend liveness probe at /api/v1/health
  app.get('/', async (_request, reply) => {
    void reply.code(200);
    return {
      status: 'ok',
      service: 'devops-mcp',
      version: '1.0.0',
      mode: 'api',
      timestamp: new Date().toISOString(),
    };
  });

  app.get('/services', (request, reply) => {
    const query = parseOrThrow(listQuerySchema, request.query, 'query');
    const includeDisabled = coerceOptionalBoolean(
      z.boolean().optional(),
      query.includeDisabled,
      'includeDisabled',
    );
    return executeApiOperation(
      deps,
      request,
      reply,
      { category: 'health', operation: 'health.list', args: { includeDisabled } },
      async () => deps.healthService.listServices({ includeDisabled }),
    );
  });

  app.get('/services/:service', (request, reply) => {
    const params = parseOrThrow(serviceParamsSchema, request.params, 'params');
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'health',
        operation: 'health.check',
        target: params.service,
      },
      () => deps.healthService.checkServiceHealth(params.service),
    );
  });

  app.get('/summary', (request, reply) => {
    const query = parseOrThrow(summaryQuerySchema, request.query, 'query');
    const checkNow = coerceOptionalBoolean(
      z.boolean().optional(),
      query.checkNow,
      'checkNow',
    );
    return executeApiOperation(
      deps,
      request,
      reply,
      { category: 'health', operation: 'health.summary', args: { checkNow } },
      () => deps.healthService.getSummary({ checkNow }),
    );
  });
}
