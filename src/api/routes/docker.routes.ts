import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  MAX_CONTAINER_LIMIT,
  MAX_CONTAINER_OFFSET,
  MAX_LOG_MAX_BYTES,
  MAX_LOG_TAIL,
  MIN_LOG_MAX_BYTES,
} from '../../services/docker.service.js';
import {
  coerceOptionalBoolean,
  executeApiOperation,
  parseOrThrow,
  type ApiDeps,
} from '../http-helpers.js';

const containerParamsSchema = z
  .object({
    id: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/, 'Invalid container identifier')
      .refine((val) => !val.includes('..'), 'Invalid container identifier'),
  })
  .strict();

const listContainersQuerySchema = z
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
      .optional(),
    nameFilter: z.string().trim().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(MAX_CONTAINER_LIMIT).optional(),
    offset: z.coerce.number().int().min(0).max(MAX_CONTAINER_OFFSET).optional(),
  })
  .strict();

const logsQuerySchema = z
  .object({
    stream: z.enum(['both', 'stdout', 'stderr']).optional(),
    tail: z.coerce.number().int().min(1).max(MAX_LOG_TAIL).optional(),
    timestamps: z.string().optional(),
    sinceSeconds: z.coerce.number().int().min(0).optional(),
    maxBytes: z.coerce
      .number()
      .int()
      .min(MIN_LOG_MAX_BYTES)
      .max(MAX_LOG_MAX_BYTES)
      .optional(),
  })
  .strict();

export async function registerDockerRoutes(
  app: FastifyInstance,
  deps: ApiDeps,
): Promise<void> {
  app.get('/containers', (request, reply) => {
    const query = parseOrThrow(listContainersQuerySchema, request.query, 'query');
    return executeApiOperation(
      deps,
      request,
      reply,
      { category: 'docker', operation: 'docker.list', args: query },
      () => deps.dockerService.listContainers(query),
    );
  });

  app.get('/containers/:id', (request, reply) => {
    const params = parseOrThrow(containerParamsSchema, request.params, 'params');
    return executeApiOperation(
      deps,
      request,
      reply,
      { category: 'docker', operation: 'docker.inspect', target: params.id },
      () => deps.dockerService.inspectContainer(params.id),
    );
  });

  app.get('/containers/:id/logs', (request, reply) => {
    const params = parseOrThrow(containerParamsSchema, request.params, 'params');
    const query = parseOrThrow(logsQuerySchema, request.query, 'query');
    const timestamps = coerceOptionalBoolean(
      z.boolean().optional(),
      query.timestamps,
      'timestamps',
    );
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'docker',
        operation: 'docker.logs',
        target: params.id,
        args: { ...query, timestamps },
      },
      () =>
        deps.dockerService.getContainerLogs(params.id, {
          stream: query.stream,
          tail: query.tail,
          timestamps,
          sinceSeconds: query.sinceSeconds,
          maxBytes: query.maxBytes,
        }),
    );
  });

  app.get('/containers/:id/stats', (request, reply) => {
    const params = parseOrThrow(containerParamsSchema, request.params, 'params');
    return executeApiOperation(
      deps,
      request,
      reply,
      { category: 'docker', operation: 'docker.stats', target: params.id },
      () => deps.dockerService.getContainerStats(params.id),
    );
  });
}
