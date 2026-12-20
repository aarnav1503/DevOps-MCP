import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  MAX_PAGE,
  MAX_PER_PAGE,
  MAX_WORKFLOW_LOG_MAX_BYTES,
  MIN_WORKFLOW_LOG_MAX_BYTES,
} from '../../services/github.service.js';
import {
  executeApiOperation,
  parseOrThrow,
  type ApiDeps,
} from '../http-helpers.js';

const ownerField = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/, 'Invalid GitHub owner');

const repoField = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9._-]{1,100}$/, 'Invalid GitHub repository name')
  .refine((val) => val !== '.' && val !== '..' && !val.includes('..'));

const repoParamsSchema = z.object({ owner: ownerField, repo: repoField }).strict();
const runParamsSchema = z
  .object({
    owner: ownerField,
    repo: repoField,
    runId: z.coerce.number().int().positive(),
  })
  .strict();

const listReposQuerySchema = z
  .object({
    owner: ownerField.optional(),
    type: z.enum(['all', 'owner', 'public', 'private', 'member']).optional(),
    sort: z.enum(['created', 'updated', 'pushed', 'full_name']).optional(),
    direction: z.enum(['asc', 'desc']).optional(),
    nameFilter: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).max(MAX_PAGE).optional(),
    perPage: z.coerce.number().int().min(1).max(MAX_PER_PAGE).optional(),
  })
  .strict();

const listCommitsQuerySchema = z
  .object({
    branch: z.string().trim().min(1).max(255).optional(),
    page: z.coerce.number().int().min(1).max(MAX_PAGE).optional(),
    perPage: z.coerce.number().int().min(1).max(MAX_PER_PAGE).optional(),
  })
  .strict();

const listPullsQuerySchema = z
  .object({
    state: z.enum(['open', 'closed', 'all']).optional(),
    page: z.coerce.number().int().min(1).max(MAX_PAGE).optional(),
    perPage: z.coerce.number().int().min(1).max(MAX_PER_PAGE).optional(),
  })
  .strict();

const listWorkflowsQuerySchema = z
  .object({
    status: z
      .enum([
        'completed',
        'action_required',
        'cancelled',
        'failure',
        'neutral',
        'skipped',
        'stale',
        'success',
        'timed_out',
        'in_progress',
        'queued',
        'requested',
        'waiting',
        'pending',
      ])
      .optional(),
    conclusion: z.string().trim().max(64).optional(),
    branch: z.string().trim().min(1).max(255).optional(),
    page: z.coerce.number().int().min(1).max(MAX_PAGE).optional(),
    perPage: z.coerce.number().int().min(1).max(MAX_PER_PAGE).optional(),
  })
  .strict();

const workflowLogsQuerySchema = z
  .object({
    jobId: z.coerce.number().int().positive().optional(),
    maxBytes: z.coerce
      .number()
      .int()
      .min(MIN_WORKFLOW_LOG_MAX_BYTES)
      .max(MAX_WORKFLOW_LOG_MAX_BYTES)
      .optional(),
  })
  .strict();

export async function registerGitHubRoutes(
  app: FastifyInstance,
  deps: ApiDeps,
): Promise<void> {
  app.get('/repositories', (request, reply) => {
    const query = parseOrThrow(listReposQuerySchema, request.query, 'query');
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'github',
        operation: 'github.repos.list',
        target: query.owner ?? null,
        args: query,
      },
      () => deps.githubService.listRepositories(query),
    );
  });

  app.get('/repositories/:owner/:repo', (request, reply) => {
    const params = parseOrThrow(repoParamsSchema, request.params, 'params');
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'github',
        operation: 'github.repos.get',
        target: `${params.owner}/${params.repo}`,
      },
      () => deps.githubService.getRepositoryDetails(params),
    );
  });

  app.get('/repositories/:owner/:repo/commits', (request, reply) => {
    const params = parseOrThrow(repoParamsSchema, request.params, 'params');
    const query = parseOrThrow(listCommitsQuerySchema, request.query, 'query');
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'github',
        operation: 'github.commits.list',
        target: `${params.owner}/${params.repo}`,
        args: query,
      },
      () => deps.githubService.listCommits({ ...params, ...query }),
    );
  });

  app.get('/repositories/:owner/:repo/pulls', (request, reply) => {
    const params = parseOrThrow(repoParamsSchema, request.params, 'params');
    const query = parseOrThrow(listPullsQuerySchema, request.query, 'query');
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'github',
        operation: 'github.prs.list',
        target: `${params.owner}/${params.repo}`,
        args: query,
      },
      () => deps.githubService.listPullRequests({ ...params, ...query }),
    );
  });

  app.get('/repositories/:owner/:repo/workflows', (request, reply) => {
    const params = parseOrThrow(repoParamsSchema, request.params, 'params');
    const query = parseOrThrow(listWorkflowsQuerySchema, request.query, 'query');
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'github',
        operation: 'github.workflows.list',
        target: `${params.owner}/${params.repo}`,
        args: query,
      },
      () => deps.githubService.getWorkflowRuns({ ...params, ...query }),
    );
  });

  app.get('/repositories/:owner/:repo/workflows/:runId', (request, reply) => {
    const params = parseOrThrow(runParamsSchema, request.params, 'params');
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'github',
        operation: 'github.workflows.get',
        target: `${params.owner}/${params.repo}#run:${params.runId}`,
      },
      () => deps.githubService.getWorkflowDetails(params),
    );
  });

  app.get('/repositories/:owner/:repo/workflows/:runId/logs', (request, reply) => {
    const params = parseOrThrow(runParamsSchema, request.params, 'params');
    const query = parseOrThrow(workflowLogsQuerySchema, request.query, 'query');
    return executeApiOperation(
      deps,
      request,
      reply,
      {
        category: 'github',
        operation: 'github.workflows.logs',
        target: `${params.owner}/${params.repo}#run:${params.runId}`,
        args: query,
      },
      () => deps.githubService.getWorkflowLogs({ ...params, ...query }),
    );
  });
}
