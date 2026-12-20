import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  MAX_PROCESS_LIMIT,
  MAX_PROCESS_OFFSET,
} from '../../services/system.service.js';
import {
  executeApiOperation,
  parseOrThrow,
  type ApiDeps,
} from '../http-helpers.js';

const processesQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(MAX_PROCESS_LIMIT).optional(),
    offset: z.coerce.number().int().min(0).max(MAX_PROCESS_OFFSET).optional(),
    sortBy: z.enum(['cpu', 'memory', 'pid', 'name']).optional(),
    sortOrder: z.enum(['asc', 'desc']).optional(),
    filter: z.string().trim().max(100).optional(),
  })
  .strict();

export async function registerSystemRoutes(
  app: FastifyInstance,
  deps: ApiDeps,
): Promise<void> {
  app.get('/metrics', (request, reply) =>
    executeApiOperation(
      deps,
      request,
      reply,
      { category: 'system', operation: 'system.metrics' },
      () => deps.systemService.getSystemMetrics(),
    ),
  );

  app.get('/cpu', (request, reply) =>
    executeApiOperation(
      deps,
      request,
      reply,
      { category: 'system', operation: 'system.cpu' },
      () => deps.systemService.getCpuInfo(),
    ),
  );

  app.get('/memory', (request, reply) =>
    executeApiOperation(
      deps,
      request,
      reply,
      { category: 'system', operation: 'system.memory' },
      () => deps.systemService.getMemoryInfo(),
    ),
  );

  app.get('/disk', (request, reply) =>
    executeApiOperation(
      deps,
      request,
      reply,
      { category: 'system', operation: 'system.disk' },
      () => deps.systemService.getDiskInfo(),
    ),
  );

  app.get('/info', (request, reply) =>
    executeApiOperation(
      deps,
      request,
      reply,
      { category: 'system', operation: 'system.info' },
      () => deps.systemService.getSystemInfo(),
    ),
  );

  app.get('/processes', (request, reply) => {
    const query = parseOrThrow(processesQuerySchema, request.query, 'query');
    return executeApiOperation(
      deps,
      request,
      reply,
      { category: 'system', operation: 'system.processes', args: query },
      () => deps.systemService.listProcesses(query),
    );
  });
}
