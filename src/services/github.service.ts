import { Octokit } from '@octokit/rest';
import type { Logger } from 'pino';
import { AppError } from '../utils/errors.js';
import { redactLogMessage } from './logs.service.js';

export const DEFAULT_GITHUB_API_URL = 'https://api.github.com';
export const DEFAULT_GITHUB_TIMEOUT_MS = 10_000;
export const DEFAULT_PAGE = 1;
export const MAX_PAGE = 1_000;
export const DEFAULT_PER_PAGE = 25;
export const MAX_PER_PAGE = 100;
export const DEFAULT_WORKFLOW_LOG_MAX_BYTES = 16_384;
export const MIN_WORKFLOW_LOG_MAX_BYTES = 1_024;
export const MAX_WORKFLOW_LOG_MAX_BYTES = 65_536;
const MAX_FAILED_JOBS_TO_FETCH = 5;
const MAX_COMMIT_MESSAGE_LENGTH = 500;

const OWNER_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/;
const REPO_PATTERN = /^[a-zA-Z0-9._-]{1,100}$/;
const BRANCH_MAX_LENGTH = 255;

export type RepoTypeFilter = 'all' | 'owner' | 'public' | 'private' | 'member';
export type RepoSort = 'created' | 'updated' | 'pushed' | 'full_name';
export type SortDirection = 'asc' | 'desc';
export type PullRequestStateFilter = 'open' | 'closed' | 'all';
export type WorkflowStatusFilter =
  | 'completed'
  | 'action_required'
  | 'cancelled'
  | 'failure'
  | 'neutral'
  | 'skipped'
  | 'stale'
  | 'success'
  | 'timed_out'
  | 'in_progress'
  | 'queued'
  | 'requested'
  | 'waiting'
  | 'pending';

export interface RepositorySummary {
  name: string;
  fullName: string;
  owner: string;
  visibility: string;
  private: boolean;
  defaultBranch: string;
  description: string | null;
  language: string | null;
  url: string;
  updatedAt: string | null;
}

export interface RepositoryDetails {
  name: string;
  fullName: string;
  owner: string;
  visibility: string;
  private: boolean;
  description: string | null;
  language: string | null;
  defaultBranch: string;
  stars: number;
  forks: number;
  openIssues: number;
  archived: boolean;
  url: string;
  createdAt: string | null;
  updatedAt: string | null;
  pushedAt: string | null;
}

export interface CommitSummary {
  sha: string;
  shortSha: string;
  author: string | null;
  message: string;
  timestamp: string | null;
  url: string;
}

export interface PullRequestSummary {
  number: number;
  title: string;
  author: string | null;
  state: string;
  draft: boolean;
  headBranch: string | null;
  baseBranch: string | null;
  url: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface WorkflowRunSummary {
  id: number;
  name: string;
  headBranch: string | null;
  headSha: string | null;
  event: string | null;
  status: string | null;
  conclusion: string | null;
  runNumber: number | null;
  attempt: number | null;
  url: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface WorkflowJobSummary {
  id: number;
  name: string;
  status: string | null;
  conclusion: string | null;
  durationSeconds: number | null;
  startedAt: string | null;
  completedAt: string | null;
  url: string;
  failedSteps: string[];
}

export interface WorkflowDetailsResult {
  repository: string;
  run: WorkflowRunSummary & {
    durationSeconds: number | null;
    startedAt: string | null;
  };
  jobs: WorkflowJobSummary[];
  timestamp: string;
}

export interface WorkflowJobLogResult {
  jobId: number;
  name: string;
  conclusion: string | null;
  bytesReturned: number;
  truncated: boolean;
  logs: string | null;
  warning: string | null;
}

export interface WorkflowLogsResult {
  repository: string;
  runId: number;
  jobs: WorkflowJobLogResult[];
  totalBytesReturned: number;
  truncated: boolean;
  maxBytes: number;
  timestamp: string;
}

/**
 * Strictly read-only adapter types for Octokit REST responses.
 * Mutating GitHub API methods are intentionally excluded.
 */
export interface RawGitHubRepo {
  name: string;
  full_name: string;
  owner?: { login?: string | null } | null;
  visibility?: string | null;
  private: boolean;
  default_branch?: string | null;
  description?: string | null;
  language?: string | null;
  stargazers_count?: number;
  forks_count?: number;
  open_issues_count?: number;
  archived?: boolean;
  html_url: string;
  created_at?: string | null;
  updated_at?: string | null;
  pushed_at?: string | null;
}

export interface RawGitHubCommit {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author?: { name?: string | null; date?: string | null } | null;
  };
  author?: { login?: string | null } | null;
}

export interface RawGitHubPullRequest {
  number: number;
  title: string;
  state: string;
  draft?: boolean;
  html_url: string;
  user?: { login?: string | null } | null;
  head?: { ref?: string | null } | null;
  base?: { ref?: string | null } | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface RawGitHubWorkflowRun {
  id: number;
  name?: string | null;
  head_branch?: string | null;
  head_sha?: string | null;
  event?: string | null;
  status?: string | null;
  conclusion?: string | null;
  run_number?: number;
  run_attempt?: number;
  html_url: string;
  created_at?: string | null;
  run_started_at?: string | null;
  updated_at?: string | null;
}

export interface RawGitHubWorkflowJob {
  id: number;
  name: string;
  status?: string | null;
  conclusion?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  html_url?: string | null;
  steps?: Array<{ name?: string | null; conclusion?: string | null }> | null;
}

export interface GitHubClientAdapter {
  listReposForAuthenticatedUser(params: {
    type?: RepoTypeFilter;
    sort: RepoSort;
    direction: SortDirection;
    perPage: number;
    page: number;
  }): Promise<RawGitHubRepo[]>;
  listReposForOwner(params: {
    owner: string;
    sort: RepoSort;
    direction: SortDirection;
    perPage: number;
    page: number;
  }): Promise<RawGitHubRepo[]>;
  getRepository(params: { owner: string; repo: string }): Promise<RawGitHubRepo>;
  listCommits(params: {
    owner: string;
    repo: string;
    sha?: string;
    perPage: number;
    page: number;
  }): Promise<RawGitHubCommit[]>;
  listPullRequests(params: {
    owner: string;
    repo: string;
    state: PullRequestStateFilter;
    perPage: number;
    page: number;
  }): Promise<RawGitHubPullRequest[]>;
  listWorkflowRuns(params: {
    owner: string;
    repo: string;
    branch?: string;
    status?: WorkflowStatusFilter;
    perPage: number;
    page: number;
  }): Promise<{ totalCount: number; runs: RawGitHubWorkflowRun[] }>;
  getWorkflowRun(params: {
    owner: string;
    repo: string;
    runId: number;
  }): Promise<RawGitHubWorkflowRun>;
  listWorkflowJobs(params: {
    owner: string;
    repo: string;
    runId: number;
  }): Promise<RawGitHubWorkflowJob[]>;
  downloadJobLogs(params: {
    owner: string;
    repo: string;
    jobId: number;
  }): Promise<string>;
}

export interface GitHubServiceOptions {
  token?: string | undefined;
  defaultOwner?: string | undefined;
  apiUrl?: string | undefined;
  timeoutMs?: number | undefined;
  allowUnauthenticated?: boolean | undefined;
  allowedOwners?: ReadonlyArray<string> | undefined;
  adapter?: GitHubClientAdapter | undefined;
  logger?: Logger | undefined;
  now?: (() => number) | undefined;
}

export function validateOwner(rawOwner: string): string {
  const trimmed = rawOwner.trim();
  if (!OWNER_PATTERN.test(trimmed)) {
    throw new AppError({
      code: 'INVALID_INPUT',
      message: 'Invalid GitHub owner or organization name.',
      expose: true,
    });
  }
  return trimmed;
}

export function validateRepo(rawRepo: string): string {
  const trimmed = rawRepo.trim();
  if (
    !REPO_PATTERN.test(trimmed) ||
    trimmed === '.' ||
    trimmed === '..' ||
    trimmed.includes('..')
  ) {
    throw new AppError({
      code: 'INVALID_INPUT',
      message: 'Invalid GitHub repository name.',
      expose: true,
    });
  }
  return trimmed;
}

export function validateBranch(rawBranch: string): string {
  const trimmed = rawBranch.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > BRANCH_MAX_LENGTH ||
    /[\s\0~^:?*[\\]/.test(trimmed) ||
    trimmed.includes('..') ||
    trimmed.startsWith('/') ||
    trimmed.endsWith('/')
  ) {
    throw new AppError({
      code: 'INVALID_INPUT',
      message: 'Invalid Git branch name.',
      expose: true,
    });
  }
  return trimmed;
}

function validatePositiveId(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new AppError({
      code: 'INVALID_INPUT',
      message: `Invalid ${label}. Must be a positive integer.`,
      expose: true,
    });
  }
  return value;
}

function computeDurationSeconds(
  startedAt: string | null | undefined,
  endedAt: string | null | undefined,
): number | null {
  if (!startedAt || !endedAt) {
    return null;
  }
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(endedAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return null;
  }
  return Math.round((endMs - startMs) / 1000);
}

function truncateUtf8Tail(
  input: string,
  maxBytes: number,
): { text: string; bytesReturned: number; truncated: boolean } {
  const sanitized = redactLogMessage(input.replace(/\r\n/g, '\n'));
  const totalBytes = Buffer.byteLength(sanitized, 'utf8');
  if (totalBytes <= maxBytes) {
    return { text: sanitized, bytesReturned: totalBytes, truncated: false };
  }

  const buffer = Buffer.from(sanitized, 'utf8');
  let sliced = buffer.subarray(buffer.length - maxBytes).toString('utf8');
  const firstNewline = sliced.indexOf('\n');
  if (firstNewline >= 0 && firstNewline < sliced.length - 1) {
    sliced = sliced.slice(firstNewline + 1);
  }
  return {
    text: sliced,
    bytesReturned: Buffer.byteLength(sliced, 'utf8'),
    truncated: true,
  };
}

function createOctokitAdapter(options: {
  token?: string | undefined;
  apiUrl: string;
  timeoutMs: number;
}): GitHubClientAdapter {
  const octokit = new Octokit({
    ...(options.token !== undefined ? { auth: options.token } : {}),
    baseUrl: options.apiUrl,
    request: {
      timeout: options.timeoutMs,
    },
    userAgent: 'devops-mcp/0.1.0',
  });

  return {
    listReposForAuthenticatedUser: async (params) => {
      const response = await octokit.rest.repos.listForAuthenticatedUser({
        ...(params.type !== undefined ? { type: params.type } : {}),
        sort: params.sort,
        direction: params.direction,
        per_page: params.perPage,
        page: params.page,
      });
      return response.data as RawGitHubRepo[];
    },
    listReposForOwner: async (params) => {
      const response = await octokit.rest.repos.listForUser({
        username: params.owner,
        sort: params.sort,
        direction: params.direction,
        per_page: params.perPage,
        page: params.page,
      });
      return response.data as RawGitHubRepo[];
    },
    getRepository: async (params) => {
      const response = await octokit.rest.repos.get({
        owner: params.owner,
        repo: params.repo,
      });
      return response.data as RawGitHubRepo;
    },
    listCommits: async (params) => {
      const response = await octokit.rest.repos.listCommits({
        owner: params.owner,
        repo: params.repo,
        ...(params.sha !== undefined ? { sha: params.sha } : {}),
        per_page: params.perPage,
        page: params.page,
      });
      return response.data as RawGitHubCommit[];
    },
    listPullRequests: async (params) => {
      const response = await octokit.rest.pulls.list({
        owner: params.owner,
        repo: params.repo,
        state: params.state,
        per_page: params.perPage,
        page: params.page,
      });
      return response.data as RawGitHubPullRequest[];
    },
    listWorkflowRuns: async (params) => {
      const response = await octokit.rest.actions.listWorkflowRunsForRepo({
        owner: params.owner,
        repo: params.repo,
        ...(params.branch !== undefined ? { branch: params.branch } : {}),
        ...(params.status !== undefined ? { status: params.status } : {}),
        per_page: params.perPage,
        page: params.page,
      });
      return {
        totalCount: response.data.total_count,
        runs: response.data.workflow_runs as RawGitHubWorkflowRun[],
      };
    },
    getWorkflowRun: async (params) => {
      const response = await octokit.rest.actions.getWorkflowRun({
        owner: params.owner,
        repo: params.repo,
        run_id: params.runId,
      });
      return response.data as RawGitHubWorkflowRun;
    },
    listWorkflowJobs: async (params) => {
      const response = await octokit.rest.actions.listJobsForWorkflowRun({
        owner: params.owner,
        repo: params.repo,
        run_id: params.runId,
        per_page: 100,
      });
      return response.data.jobs as RawGitHubWorkflowJob[];
    },
    downloadJobLogs: async (params) => {
      const response =
        await octokit.rest.actions.downloadJobLogsForWorkflowRun({
          owner: params.owner,
          repo: params.repo,
          job_id: params.jobId,
        });
      if (typeof response.data === 'string') {
        return response.data;
      }
      if (response.data instanceof ArrayBuffer) {
        return Buffer.from(response.data).toString('utf8');
      }
      return String(response.data ?? '');
    },
  };
}

function getHeader(
  error: unknown,
  headerName: string,
): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const headers = (
    error as { response?: { headers?: Record<string, unknown> } }
  ).response?.headers;
  if (headers === undefined || headers === null) {
    return undefined;
  }
  const value = headers[headerName] ?? headers[headerName.toLowerCase()];
  return typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : undefined;
}

function extractStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const status = (error as { status?: unknown }).status;
  return typeof status === 'number' ? status : undefined;
}

function mapGitHubError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const status = extractStatus(error);
  const remaining = getHeader(error, 'x-ratelimit-remaining');
  const retryAfter = getHeader(error, 'retry-after');
  const message =
    error instanceof Error ? error.message.toLowerCase() : '';

  if (status === 401) {
    return new AppError({
      code: 'PERMISSION_DENIED',
      message: 'GitHub authentication failed. Verify GITHUB_TOKEN.',
      expose: true,
      cause: error,
    });
  }

  if (
    status === 429 ||
    (status === 403 &&
      (remaining === '0' || message.includes('rate limit')))
  ) {
    const suffix =
      retryAfter !== undefined && /^\d+$/.test(retryAfter)
        ? ` Retry after ${retryAfter} seconds.`
        : '';
    return new AppError({
      code: 'DEPENDENCY_UNAVAILABLE',
      message: `GitHub API rate limit exceeded.${suffix}`,
      expose: true,
      cause: error,
    });
  }

  if (status === 403) {
    return new AppError({
      code: 'PERMISSION_DENIED',
      message:
        'GitHub access denied. Verify token permissions for this resource.',
      expose: true,
      cause: error,
    });
  }

  if (status === 404) {
    return new AppError({
      code: 'NOT_FOUND',
      message:
        'GitHub repository or resource not found (or inaccessible with current credentials).',
      expose: true,
      cause: error,
    });
  }

  if (status === 410) {
    return new AppError({
      code: 'NOT_FOUND',
      message: 'Requested GitHub workflow logs have expired or been deleted.',
      expose: true,
      cause: error,
    });
  }

  if (
    (typeof error === 'object' &&
      error !== null &&
      ((error as { code?: unknown }).code === 'ETIMEDOUT' ||
        (error as { name?: unknown }).name === 'AbortError')) ||
    message.includes('timeout')
  ) {
    return new AppError({
      code: 'DEPENDENCY_UNAVAILABLE',
      message: 'GitHub API request timed out.',
      expose: true,
      cause: error,
    });
  }

  return new AppError({
    code: 'INTERNAL_ERROR',
    message: 'GitHub API request failed.',
    expose: false,
    cause: error,
  });
}

async function withTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(
        new AppError({
          code: 'DEPENDENCY_UNAVAILABLE',
          message: `Timed out waiting for GitHub ${label} after ${timeoutMs}ms`,
          expose: true,
        }),
      );
    }, timeoutMs);
    timer.unref?.();
  });

  try {
    return await Promise.race([operation(), timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export class GitHubService {
  private readonly adapter: GitHubClientAdapter;
  private readonly hasToken: boolean;
  private readonly defaultOwner: string | undefined;
  private readonly allowUnauthenticated: boolean;
  private readonly allowedOwners: ReadonlySet<string> | null;
  private readonly timeoutMs: number;
  private readonly logger: Logger | undefined;
  private readonly now: () => number;

  constructor(options: GitHubServiceOptions = {}) {
    this.hasToken =
      options.token !== undefined && options.token.trim().length > 0;
    this.defaultOwner =
      options.defaultOwner !== undefined &&
      options.defaultOwner.trim().length > 0
        ? options.defaultOwner.trim()
        : undefined;
    this.allowUnauthenticated = options.allowUnauthenticated ?? true;
    this.allowedOwners =
      options.allowedOwners !== undefined && options.allowedOwners.length > 0
        ? new Set(options.allowedOwners.map((owner) => owner.toLowerCase()))
        : null;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_GITHUB_TIMEOUT_MS;
    this.logger = options.logger;
    this.now = options.now ?? (() => Date.now());
    this.adapter =
      options.adapter ??
      createOctokitAdapter({
        ...(this.hasToken && options.token !== undefined
          ? { token: options.token.trim() }
          : {}),
        apiUrl: options.apiUrl ?? DEFAULT_GITHUB_API_URL,
        timeoutMs: this.timeoutMs,
      });
  }

  private timestampIso(): string {
    return new Date(this.now()).toISOString();
  }

  private ensureAuthAllowed(requiresAuth: boolean): void {
    if (requiresAuth && !this.hasToken) {
      throw new AppError({
        code: 'CONFIG_ERROR',
        message: 'GITHUB_TOKEN is required for this operation.',
        expose: true,
      });
    }
    if (!this.hasToken && !this.allowUnauthenticated) {
      throw new AppError({
        code: 'CONFIG_ERROR',
        message:
          'GITHUB_TOKEN is not configured and unauthenticated access is disabled.',
        expose: true,
      });
    }
  }

  private resolveOwner(rawOwner: string | undefined, required: boolean): string | undefined {
    const candidate = rawOwner ?? this.defaultOwner;
    if (candidate === undefined || candidate.trim().length === 0) {
      if (required) {
        throw new AppError({
          code: 'INVALID_INPUT',
          message:
            'Repository owner is required (pass "owner" or configure GITHUB_OWNER).',
          expose: true,
        });
      }
      return undefined;
    }

    const validated = validateOwner(candidate);
    if (
      this.allowedOwners !== null &&
      !this.allowedOwners.has(validated.toLowerCase())
    ) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Requested GitHub owner is not in GITHUB_ALLOWED_OWNERS.',
        expose: true,
      });
    }
    return validated;
  }

  private async runApi<T>(
    label: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    try {
      return await withTimeout(operation, this.timeoutMs, label);
    } catch (error) {
      const mapped = mapGitHubError(error);
      this.logger?.warn(
        { code: mapped.code, operation: label },
        'GitHub API operation failed',
      );
      throw mapped;
    }
  }

  public async listRepositories(options: {
    owner?: string | undefined;
    type?: RepoTypeFilter | undefined;
    sort?: RepoSort | undefined;
    direction?: SortDirection | undefined;
    nameFilter?: string | undefined;
    page?: number | undefined;
    perPage?: number | undefined;
  } = {}): Promise<{
    owner: string | null;
    repositories: RepositorySummary[];
    pagination: {
      page: number;
      perPage: number;
      returned: number;
      hasMore: boolean;
    };
    timestamp: string;
  }> {
    const owner = this.resolveOwner(options.owner, false);
    this.ensureAuthAllowed(owner === undefined);

    const sort: RepoSort = options.sort ?? 'updated';
    const direction: SortDirection = options.direction ?? 'desc';
    const page = Math.min(MAX_PAGE, Math.max(1, Math.trunc(options.page ?? DEFAULT_PAGE)));
    const perPage = Math.min(
      MAX_PER_PAGE,
      Math.max(1, Math.trunc(options.perPage ?? DEFAULT_PER_PAGE)),
    );
    const nameFilter = options.nameFilter?.trim().toLowerCase() ?? '';

    const rawRepos = await this.runApi('list repositories', () =>
      owner !== undefined
        ? this.adapter.listReposForOwner({
            owner,
            sort,
            direction,
            perPage,
            page,
          })
        : this.adapter.listReposForAuthenticatedUser({
            ...(options.type !== undefined ? { type: options.type } : {}),
            sort,
            direction,
            perPage,
            page,
          }),
    );

    const mapped: RepositorySummary[] = rawRepos
      .filter((repo) => {
        if (
          this.allowedOwners !== null &&
          repo.owner?.login &&
          !this.allowedOwners.has(repo.owner.login.toLowerCase())
        ) {
          return false;
        }
        if (
          nameFilter.length > 0 &&
          !repo.name.toLowerCase().includes(nameFilter)
        ) {
          return false;
        }
        return true;
      })
      .map((repo) => ({
        name: repo.name,
        fullName: repo.full_name,
        owner: repo.owner?.login ?? owner ?? 'unknown',
        visibility: repo.visibility ?? (repo.private ? 'private' : 'public'),
        private: Boolean(repo.private),
        defaultBranch: repo.default_branch ?? 'main',
        description: repo.description ?? null,
        language: repo.language ?? null,
        url: repo.html_url,
        updatedAt: repo.updated_at ?? null,
      }));

    return {
      owner: owner ?? null,
      repositories: mapped,
      pagination: {
        page,
        perPage,
        returned: mapped.length,
        hasMore: rawRepos.length === perPage,
      },
      timestamp: this.timestampIso(),
    };
  }

  public async getRepositoryDetails(options: {
    owner?: string | undefined;
    repo: string;
  }): Promise<RepositoryDetails & { timestamp: string }> {
    const owner = this.resolveOwner(options.owner, true)!;
    const repo = validateRepo(options.repo);
    this.ensureAuthAllowed(false);

    const raw = await this.runApi('get repository details', () =>
      this.adapter.getRepository({ owner, repo }),
    );

    return {
      name: raw.name,
      fullName: raw.full_name,
      owner: raw.owner?.login ?? owner,
      visibility: raw.visibility ?? (raw.private ? 'private' : 'public'),
      private: Boolean(raw.private),
      description: raw.description ?? null,
      language: raw.language ?? null,
      defaultBranch: raw.default_branch ?? 'main',
      stars: raw.stargazers_count ?? 0,
      forks: raw.forks_count ?? 0,
      openIssues: raw.open_issues_count ?? 0,
      archived: Boolean(raw.archived),
      url: raw.html_url,
      createdAt: raw.created_at ?? null,
      updatedAt: raw.updated_at ?? null,
      pushedAt: raw.pushed_at ?? null,
      timestamp: this.timestampIso(),
    };
  }

  public async listCommits(options: {
    owner?: string | undefined;
    repo: string;
    branch?: string | undefined;
    page?: number | undefined;
    perPage?: number | undefined;
  }): Promise<{
    repository: string;
    branch: string | null;
    commits: CommitSummary[];
    pagination: {
      page: number;
      perPage: number;
      returned: number;
      hasMore: boolean;
    };
    timestamp: string;
  }> {
    const owner = this.resolveOwner(options.owner, true)!;
    const repo = validateRepo(options.repo);
    const branch =
      options.branch !== undefined ? validateBranch(options.branch) : undefined;
    this.ensureAuthAllowed(false);

    const page = Math.min(MAX_PAGE, Math.max(1, Math.trunc(options.page ?? DEFAULT_PAGE)));
    const perPage = Math.min(
      MAX_PER_PAGE,
      Math.max(1, Math.trunc(options.perPage ?? DEFAULT_PER_PAGE)),
    );

    const rawCommits = await this.runApi('list commits', () =>
      this.adapter.listCommits({
        owner,
        repo,
        ...(branch !== undefined ? { sha: branch } : {}),
        perPage,
        page,
      }),
    );

    const commits: CommitSummary[] = rawCommits.map((item) => ({
      sha: item.sha,
      shortSha: item.sha.slice(0, 7),
      author:
        item.author?.login ?? item.commit.author?.name ?? null,
      message: redactLogMessage(
        item.commit.message.slice(0, MAX_COMMIT_MESSAGE_LENGTH),
      ),
      timestamp: item.commit.author?.date ?? null,
      url: item.html_url,
    }));

    return {
      repository: `${owner}/${repo}`,
      branch: branch ?? null,
      commits,
      pagination: {
        page,
        perPage,
        returned: commits.length,
        hasMore: rawCommits.length === perPage,
      },
      timestamp: this.timestampIso(),
    };
  }

  public async listPullRequests(options: {
    owner?: string | undefined;
    repo: string;
    state?: PullRequestStateFilter | undefined;
    page?: number | undefined;
    perPage?: number | undefined;
  }): Promise<{
    repository: string;
    state: PullRequestStateFilter;
    pullRequests: PullRequestSummary[];
    pagination: {
      page: number;
      perPage: number;
      returned: number;
      hasMore: boolean;
    };
    timestamp: string;
  }> {
    const owner = this.resolveOwner(options.owner, true)!;
    const repo = validateRepo(options.repo);
    const state: PullRequestStateFilter = options.state ?? 'open';
    this.ensureAuthAllowed(false);

    const page = Math.min(MAX_PAGE, Math.max(1, Math.trunc(options.page ?? DEFAULT_PAGE)));
    const perPage = Math.min(
      MAX_PER_PAGE,
      Math.max(1, Math.trunc(options.perPage ?? DEFAULT_PER_PAGE)),
    );

    const rawPrs = await this.runApi('list pull requests', () =>
      this.adapter.listPullRequests({ owner, repo, state, perPage, page }),
    );

    const pullRequests: PullRequestSummary[] = rawPrs.map((pr) => ({
      number: pr.number,
      title: redactLogMessage(pr.title),
      author: pr.user?.login ?? null,
      state: pr.state,
      draft: Boolean(pr.draft),
      headBranch: pr.head?.ref ?? null,
      baseBranch: pr.base?.ref ?? null,
      url: pr.html_url,
      createdAt: pr.created_at ?? null,
      updatedAt: pr.updated_at ?? null,
    }));

    return {
      repository: `${owner}/${repo}`,
      state,
      pullRequests,
      pagination: {
        page,
        perPage,
        returned: pullRequests.length,
        hasMore: rawPrs.length === perPage,
      },
      timestamp: this.timestampIso(),
    };
  }

  public async getWorkflowRuns(options: {
    owner?: string | undefined;
    repo: string;
    status?: WorkflowStatusFilter | undefined;
    conclusion?: string | undefined;
    branch?: string | undefined;
    page?: number | undefined;
    perPage?: number | undefined;
  }): Promise<{
    repository: string;
    totalCount: number;
    runs: WorkflowRunSummary[];
    pagination: {
      page: number;
      perPage: number;
      returned: number;
      hasMore: boolean;
    };
    timestamp: string;
  }> {
    const owner = this.resolveOwner(options.owner, true)!;
    const repo = validateRepo(options.repo);
    const branch =
      options.branch !== undefined ? validateBranch(options.branch) : undefined;
    this.ensureAuthAllowed(false);

    const page = Math.min(MAX_PAGE, Math.max(1, Math.trunc(options.page ?? DEFAULT_PAGE)));
    const perPage = Math.min(
      MAX_PER_PAGE,
      Math.max(1, Math.trunc(options.perPage ?? DEFAULT_PER_PAGE)),
    );

    const apiStatus =
      options.status ??
      (options.conclusion as WorkflowStatusFilter | undefined);

    const raw = await this.runApi('list workflow runs', () =>
      this.adapter.listWorkflowRuns({
        owner,
        repo,
        ...(branch !== undefined ? { branch } : {}),
        ...(apiStatus !== undefined ? { status: apiStatus } : {}),
        perPage,
        page,
      }),
    );

    const conclusionFilter = options.conclusion?.trim().toLowerCase() ?? '';
    const runs: WorkflowRunSummary[] = raw.runs
      .filter((run) =>
        conclusionFilter.length > 0
          ? (run.conclusion ?? '').toLowerCase() === conclusionFilter
          : true,
      )
      .map((run) => ({
        id: run.id,
        name: run.name ?? 'workflow',
        headBranch: run.head_branch ?? null,
        headSha: run.head_sha ?? null,
        event: run.event ?? null,
        status: run.status ?? null,
        conclusion: run.conclusion ?? null,
        runNumber: run.run_number ?? null,
        attempt: run.run_attempt ?? null,
        url: run.html_url,
        createdAt: run.created_at ?? null,
        updatedAt: run.updated_at ?? null,
      }));

    return {
      repository: `${owner}/${repo}`,
      totalCount: raw.totalCount,
      runs,
      pagination: {
        page,
        perPage,
        returned: runs.length,
        hasMore: raw.runs.length === perPage,
      },
      timestamp: this.timestampIso(),
    };
  }

  public async getWorkflowDetails(options: {
    owner?: string | undefined;
    repo: string;
    runId: number;
  }): Promise<WorkflowDetailsResult> {
    const owner = this.resolveOwner(options.owner, true)!;
    const repo = validateRepo(options.repo);
    const runId = validatePositiveId(options.runId, 'workflow runId');
    this.ensureAuthAllowed(false);

    const [run, rawJobs] = await this.runApi('get workflow details', () =>
      Promise.all([
        this.adapter.getWorkflowRun({ owner, repo, runId }),
        this.adapter.listWorkflowJobs({ owner, repo, runId }),
      ]),
    );

    const startedAt = run.run_started_at ?? run.created_at ?? null;
    const jobs: WorkflowJobSummary[] = rawJobs.map((job) => ({
      id: job.id,
      name: job.name,
      status: job.status ?? null,
      conclusion: job.conclusion ?? null,
      durationSeconds: computeDurationSeconds(job.started_at, job.completed_at),
      startedAt: job.started_at ?? null,
      completedAt: job.completed_at ?? null,
      url: job.html_url ?? run.html_url,
      failedSteps: (job.steps ?? [])
        .filter((step) => step.conclusion === 'failure')
        .map((step) => step.name ?? 'unnamed step'),
    }));

    return {
      repository: `${owner}/${repo}`,
      run: {
        id: run.id,
        name: run.name ?? 'workflow',
        headBranch: run.head_branch ?? null,
        headSha: run.head_sha ?? null,
        event: run.event ?? null,
        status: run.status ?? null,
        conclusion: run.conclusion ?? null,
        runNumber: run.run_number ?? null,
        attempt: run.run_attempt ?? null,
        durationSeconds: computeDurationSeconds(startedAt, run.updated_at),
        startedAt,
        url: run.html_url,
        createdAt: run.created_at ?? null,
        updatedAt: run.updated_at ?? null,
      },
      jobs,
      timestamp: this.timestampIso(),
    };
  }

  public async getWorkflowLogs(options: {
    owner?: string | undefined;
    repo: string;
    runId: number;
    jobId?: number | undefined;
    maxBytes?: number | undefined;
  }): Promise<WorkflowLogsResult> {
    const owner = this.resolveOwner(options.owner, true)!;
    const repo = validateRepo(options.repo);
    const runId = validatePositiveId(options.runId, 'workflow runId');
    const requestedJobId =
      options.jobId !== undefined
        ? validatePositiveId(options.jobId, 'workflow jobId')
        : undefined;
    const maxBytes = Math.min(
      MAX_WORKFLOW_LOG_MAX_BYTES,
      Math.max(
        MIN_WORKFLOW_LOG_MAX_BYTES,
        Math.trunc(options.maxBytes ?? DEFAULT_WORKFLOW_LOG_MAX_BYTES),
      ),
    );
    this.ensureAuthAllowed(false);

    const allJobs = await this.runApi('list workflow jobs', () =>
      this.adapter.listWorkflowJobs({ owner, repo, runId }),
    );

    const targetJobs =
      requestedJobId !== undefined
        ? allJobs.filter((job) => job.id === requestedJobId)
        : allJobs
            .filter(
              (job) =>
                job.conclusion === 'failure' ||
                job.conclusion === 'timed_out' ||
                job.conclusion === 'cancelled',
            )
            .slice(0, MAX_FAILED_JOBS_TO_FETCH);

    if (requestedJobId !== undefined && targetJobs.length === 0) {
      throw new AppError({
        code: 'NOT_FOUND',
        message: 'Requested workflow job was not found in this workflow run.',
        expose: true,
      });
    }

    const jobResults: WorkflowJobLogResult[] = [];
    let remainingBudget = maxBytes;
    let totalBytesReturned = 0;
    let anyTruncated = false;

    for (const job of targetJobs) {
      if (remainingBudget <= 0) {
        anyTruncated = true;
        jobResults.push({
          jobId: job.id,
          name: job.name,
          conclusion: job.conclusion ?? null,
          bytesReturned: 0,
          truncated: true,
          logs: null,
          warning: 'Skipped because total maxBytes response limit was reached.',
        });
        continue;
      }

      try {
        const rawText = await this.runApi('download job logs', () =>
          this.adapter.downloadJobLogs({ owner, repo, jobId: job.id }),
        );
        const bounded = truncateUtf8Tail(rawText, remainingBudget);
        remainingBudget -= bounded.bytesReturned;
        totalBytesReturned += bounded.bytesReturned;
        if (bounded.truncated) {
          anyTruncated = true;
        }
        jobResults.push({
          jobId: job.id,
          name: job.name,
          conclusion: job.conclusion ?? null,
          bytesReturned: bounded.bytesReturned,
          truncated: bounded.truncated,
          logs: bounded.text,
          warning: null,
        });
      } catch (error) {
        const mapped = mapGitHubError(error);
        jobResults.push({
          jobId: job.id,
          name: job.name,
          conclusion: job.conclusion ?? null,
          bytesReturned: 0,
          truncated: false,
          logs: null,
          warning: mapped.toPublicMessage(),
        });
      }
    }

    return {
      repository: `${owner}/${repo}`,
      runId,
      jobs: jobResults,
      totalBytesReturned,
      truncated: anyTruncated,
      maxBytes,
      timestamp: this.timestampIso(),
    };
  }
}
