import type { McpServer } from '@modelcontextprotocol/server';
import type { Logger } from 'pino';
import { z } from 'zod';
import {
  DEFAULT_PAGE,
  DEFAULT_PER_PAGE,
  DEFAULT_WORKFLOW_LOG_MAX_BYTES,
  MAX_PAGE,
  MAX_PER_PAGE,
  MAX_WORKFLOW_LOG_MAX_BYTES,
  MIN_WORKFLOW_LOG_MAX_BYTES,
  type GitHubService,
} from '../../services/github.service.js';
import { formatToolError } from '../../utils/errors.js';

const READ_ONLY_GITHUB_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

const ownerSchema = z
  .string()
  .trim()
  .regex(
    /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/,
    'Owner must be a valid GitHub username or organization name',
  )
  .optional()
  .describe('GitHub username or organization (defaults to configured GITHUB_OWNER)');

const repoSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9._-]{1,100}$/, 'Invalid GitHub repository name')
  .refine(
    (val) => val !== '.' && val !== '..' && !val.includes('..'),
    'Invalid GitHub repository name',
  )
  .describe('GitHub repository name');

const branchSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine(
    (val) =>
      !/[\s\0~^:?*[\\]/.test(val) &&
      !val.includes('..') &&
      !val.startsWith('/') &&
      !val.endsWith('/'),
    'Invalid Git branch name',
  )
  .optional()
  .describe('Optional Git branch name');

const pageSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_PAGE)
  .optional()
  .describe(`Page number (1–${MAX_PAGE}, default ${DEFAULT_PAGE})`);

const perPageSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_PER_PAGE)
  .optional()
  .describe(`Results per page (1–${MAX_PER_PAGE}, default ${DEFAULT_PER_PAGE})`);

const paginationOutputSchema = z.object({
  page: z.number().int().positive(),
  perPage: z.number().int().positive(),
  returned: z.number().int().nonnegative(),
  hasMore: z.boolean(),
});

const workflowStatusSchema = z.enum([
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
]);

const listRepositoriesInputSchema = z
  .object({
    owner: ownerSchema,
    type: z
      .enum(['all', 'owner', 'public', 'private', 'member'])
      .optional()
      .describe('Repository type filter (used when listing authenticated user repos)'),
    sort: z
      .enum(['created', 'updated', 'pushed', 'full_name'])
      .optional()
      .describe('Sort field (default "updated")'),
    direction: z
      .enum(['asc', 'desc'])
      .optional()
      .describe('Sort direction (default "desc")'),
    nameFilter: z
      .string()
      .trim()
      .max(100)
      .optional()
      .describe('Optional case-insensitive substring filter on repository name'),
    page: pageSchema,
    perPage: perPageSchema,
  })
  .strict();

const listRepositoriesOutputSchema = z.object({
  owner: z.string().nullable(),
  repositories: z.array(
    z.object({
      name: z.string(),
      fullName: z.string(),
      owner: z.string(),
      visibility: z.string(),
      private: z.boolean(),
      defaultBranch: z.string(),
      description: z.string().nullable(),
      language: z.string().nullable(),
      url: z.string(),
      updatedAt: z.string().nullable(),
    }),
  ),
  pagination: paginationOutputSchema,
  timestamp: z.string(),
});

const getRepositoryDetailsInputSchema = z
  .object({
    owner: ownerSchema,
    repo: repoSchema,
  })
  .strict();

const getRepositoryDetailsOutputSchema = z.object({
  name: z.string(),
  fullName: z.string(),
  owner: z.string(),
  visibility: z.string(),
  private: z.boolean(),
  description: z.string().nullable(),
  language: z.string().nullable(),
  defaultBranch: z.string(),
  stars: z.number().int().nonnegative(),
  forks: z.number().int().nonnegative(),
  openIssues: z.number().int().nonnegative(),
  archived: z.boolean(),
  url: z.string(),
  createdAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
  pushedAt: z.string().nullable(),
  timestamp: z.string(),
});

const listCommitsInputSchema = z
  .object({
    owner: ownerSchema,
    repo: repoSchema,
    branch: branchSchema,
    page: pageSchema,
    perPage: perPageSchema,
  })
  .strict();

const listCommitsOutputSchema = z.object({
  repository: z.string(),
  branch: z.string().nullable(),
  commits: z.array(
    z.object({
      sha: z.string(),
      shortSha: z.string(),
      author: z.string().nullable(),
      message: z.string(),
      timestamp: z.string().nullable(),
      url: z.string(),
    }),
  ),
  pagination: paginationOutputSchema,
  timestamp: z.string(),
});

const listPullRequestsInputSchema = z
  .object({
    owner: ownerSchema,
    repo: repoSchema,
    state: z
      .enum(['open', 'closed', 'all'])
      .optional()
      .describe('Filter pull requests by state (default "open")'),
    page: pageSchema,
    perPage: perPageSchema,
  })
  .strict();

const listPullRequestsOutputSchema = z.object({
  repository: z.string(),
  state: z.enum(['open', 'closed', 'all']),
  pullRequests: z.array(
    z.object({
      number: z.number().int().positive(),
      title: z.string(),
      author: z.string().nullable(),
      state: z.string(),
      draft: z.boolean(),
      headBranch: z.string().nullable(),
      baseBranch: z.string().nullable(),
      url: z.string(),
      createdAt: z.string().nullable(),
      updatedAt: z.string().nullable(),
    }),
  ),
  pagination: paginationOutputSchema,
  timestamp: z.string(),
});

const getWorkflowRunsInputSchema = z
  .object({
    owner: ownerSchema,
    repo: repoSchema,
    status: workflowStatusSchema
      .optional()
      .describe('Optional workflow run status filter'),
    conclusion: z
      .enum([
        'success',
        'failure',
        'neutral',
        'cancelled',
        'skipped',
        'timed_out',
        'action_required',
        'stale',
      ])
      .optional()
      .describe('Optional workflow run conclusion filter'),
    branch: branchSchema,
    page: pageSchema,
    perPage: perPageSchema,
  })
  .strict();

const workflowRunSummarySchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  headBranch: z.string().nullable(),
  headSha: z.string().nullable(),
  event: z.string().nullable(),
  status: z.string().nullable(),
  conclusion: z.string().nullable(),
  runNumber: z.number().int().nullable(),
  attempt: z.number().int().nullable(),
  url: z.string(),
  createdAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
});

const getWorkflowRunsOutputSchema = z.object({
  repository: z.string(),
  totalCount: z.number().int().nonnegative(),
  runs: z.array(workflowRunSummarySchema),
  pagination: paginationOutputSchema,
  timestamp: z.string(),
});

const getWorkflowDetailsInputSchema = z
  .object({
    owner: ownerSchema,
    repo: repoSchema,
    runId: z.number().int().positive().describe('GitHub Actions workflow run ID'),
  })
  .strict();

const getWorkflowDetailsOutputSchema = z.object({
  repository: z.string(),
  run: workflowRunSummarySchema.extend({
    durationSeconds: z.number().int().nonnegative().nullable(),
    startedAt: z.string().nullable(),
  }),
  jobs: z.array(
    z.object({
      id: z.number().int().positive(),
      name: z.string(),
      status: z.string().nullable(),
      conclusion: z.string().nullable(),
      durationSeconds: z.number().int().nonnegative().nullable(),
      startedAt: z.string().nullable(),
      completedAt: z.string().nullable(),
      url: z.string(),
      failedSteps: z.array(z.string()),
    }),
  ),
  timestamp: z.string(),
});

const getWorkflowLogsInputSchema = z
  .object({
    owner: ownerSchema,
    repo: repoSchema,
    runId: z.number().int().positive().describe('GitHub Actions workflow run ID'),
    jobId: z
      .number()
      .int()
      .positive()
      .optional()
      .describe('Optional specific job ID (defaults to failed/timed-out/cancelled jobs, max 5)'),
    maxBytes: z
      .number()
      .int()
      .min(MIN_WORKFLOW_LOG_MAX_BYTES)
      .max(MAX_WORKFLOW_LOG_MAX_BYTES)
      .optional()
      .describe(
        `Maximum total returned log size in bytes (${MIN_WORKFLOW_LOG_MAX_BYTES}–${MAX_WORKFLOW_LOG_MAX_BYTES}, default ${DEFAULT_WORKFLOW_LOG_MAX_BYTES})`,
      ),
  })
  .strict();

const getWorkflowLogsOutputSchema = z.object({
  repository: z.string(),
  runId: z.number().int().positive(),
  jobs: z.array(
    z.object({
      jobId: z.number().int().positive(),
      name: z.string(),
      conclusion: z.string().nullable(),
      bytesReturned: z.number().int().nonnegative(),
      truncated: z.boolean(),
      logs: z.string().nullable(),
      warning: z.string().nullable(),
    }),
  ),
  totalBytesReturned: z.number().int().nonnegative(),
  truncated: z.boolean(),
  maxBytes: z.number().int().positive(),
  timestamp: z.string(),
});

function toToolResult<T extends object>(payload: T) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
    structuredContent: payload as unknown as Record<string, unknown>,
  };
}

export function registerGitHubTools(
  server: McpServer,
  githubService: GitHubService,
  logger: Logger,
): void {
  server.registerTool(
    'list_repositories',
    {
      title: 'List GitHub Repositories',
      description:
        'Lists accessible GitHub repositories (read-only) with optional owner, type, name filter, sorting, and pagination.',
      inputSchema: listRepositoriesInputSchema,
      outputSchema: listRepositoriesOutputSchema,
      annotations: READ_ONLY_GITHUB_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await githubService.listRepositories(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'list_repositories');
      }
    },
  );

  server.registerTool(
    'get_repository_details',
    {
      title: 'Get Repository Details',
      description:
        'Returns read-only metadata for a GitHub repository including description, language, stars, forks, open issues, and default branch.',
      inputSchema: getRepositoryDetailsInputSchema,
      outputSchema: getRepositoryDetailsOutputSchema,
      annotations: READ_ONLY_GITHUB_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await githubService.getRepositoryDetails(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'get_repository_details');
      }
    },
  );

  server.registerTool(
    'list_commits',
    {
      title: 'List Repository Commits',
      description:
        'Lists recent commits for a GitHub repository (optionally scoped to a branch) with SHA, author, redacted message, and timestamp.',
      inputSchema: listCommitsInputSchema,
      outputSchema: listCommitsOutputSchema,
      annotations: READ_ONLY_GITHUB_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await githubService.listCommits(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'list_commits');
      }
    },
  );

  server.registerTool(
    'list_pull_requests',
    {
      title: 'List Pull Requests',
      description:
        'Lists open, closed, or all pull requests for a GitHub repository with title, author, state, branches, and URL.',
      inputSchema: listPullRequestsInputSchema,
      outputSchema: listPullRequestsOutputSchema,
      annotations: READ_ONLY_GITHUB_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await githubService.listPullRequests(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'list_pull_requests');
      }
    },
  );

  server.registerTool(
    'get_workflow_runs',
    {
      title: 'Get Workflow Runs',
      description:
        'Lists GitHub Actions workflow runs for a repository with optional status, conclusion, branch, and pagination filters.',
      inputSchema: getWorkflowRunsInputSchema,
      outputSchema: getWorkflowRunsOutputSchema,
      annotations: READ_ONLY_GITHUB_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await githubService.getWorkflowRuns(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'get_workflow_runs');
      }
    },
  );

  server.registerTool(
    'get_workflow_details',
    {
      title: 'Get Workflow Run Details',
      description:
        'Returns details for a specific GitHub Actions workflow run including jobs, status, conclusion, duration, and failed step names.',
      inputSchema: getWorkflowDetailsInputSchema,
      outputSchema: getWorkflowDetailsOutputSchema,
      annotations: READ_ONLY_GITHUB_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await githubService.getWorkflowDetails(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'get_workflow_details');
      }
    },
  );

  server.registerTool(
    'get_workflow_logs',
    {
      title: 'Get Workflow Job Logs',
      description:
        'Retrieves bounded, secret-redacted logs for failed GitHub Actions workflow jobs (or a specific jobId) within strict maxBytes limits.',
      inputSchema: getWorkflowLogsInputSchema,
      outputSchema: getWorkflowLogsOutputSchema,
      annotations: READ_ONLY_GITHUB_ANNOTATIONS,
    },
    async (args) => {
      try {
        const result = await githubService.getWorkflowLogs(args);
        return toToolResult(result);
      } catch (error) {
        return formatToolError(error, logger, 'get_workflow_logs');
      }
    },
  );
}
