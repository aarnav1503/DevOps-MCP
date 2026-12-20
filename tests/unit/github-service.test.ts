import { describe, expect, it, vi } from 'vitest';
import {
  GitHubService,
  validateBranch,
  validateOwner,
  validateRepo,
  type GitHubClientAdapter,
} from '../../src/services/github.service.js';
import { AppError } from '../../src/utils/errors.js';

function createMockAdapter(
  overrides: Partial<GitHubClientAdapter> = {},
): GitHubClientAdapter {
  return {
    listReposForAuthenticatedUser: vi.fn(async () => [
      {
        name: 'devops-mcp',
        full_name: 'octo-org/devops-mcp',
        owner: { login: 'octo-org' },
        visibility: 'private',
        private: true,
        default_branch: 'main',
        description: 'Backend MCP server',
        language: 'TypeScript',
        html_url: 'https://github.com/octo-org/devops-mcp',
        updated_at: '2026-03-01T00:00:00Z',
      },
    ]),
    listReposForOwner: vi.fn(async () => [
      {
        name: 'public-api',
        full_name: 'octo-org/public-api',
        owner: { login: 'octo-org' },
        visibility: 'public',
        private: false,
        default_branch: 'main',
        description: 'Public API',
        language: 'TypeScript',
        html_url: 'https://github.com/octo-org/public-api',
        updated_at: '2026-03-01T00:00:00Z',
      },
      {
        name: 'docs',
        full_name: 'octo-org/docs',
        owner: { login: 'octo-org' },
        visibility: 'public',
        private: false,
        default_branch: 'main',
        description: 'Docs',
        language: 'Markdown',
        html_url: 'https://github.com/octo-org/docs',
        updated_at: '2026-03-01T00:00:00Z',
      },
    ]),
    getRepository: vi.fn(async () => ({
      name: 'public-api',
      full_name: 'octo-org/public-api',
      owner: { login: 'octo-org' },
      visibility: 'public',
      private: false,
      default_branch: 'main',
      description: 'Public API service',
      language: 'TypeScript',
      stargazers_count: 42,
      forks_count: 7,
      open_issues_count: 3,
      archived: false,
      html_url: 'https://github.com/octo-org/public-api',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2026-03-01T00:00:00Z',
      pushed_at: '2026-03-02T00:00:00Z',
    })),
    listCommits: vi.fn(async () => [
      {
        sha: 'abcdef1234567890abcdef1234567890abcdef12',
        html_url: 'https://github.com/octo-org/public-api/commit/abcdef1',
        author: { login: 'alice' },
        commit: {
          message: 'Fix auth bug token=SECRET_COMMIT_TOKEN',
          author: { name: 'Alice', date: '2026-03-02T10:00:00Z' },
        },
      },
    ]),
    listPullRequests: vi.fn(async () => [
      {
        number: 12,
        title: 'Add health check endpoint',
        state: 'open',
        draft: false,
        html_url: 'https://github.com/octo-org/public-api/pull/12',
        user: { login: 'bob' },
        head: { ref: 'feat/health' },
        base: { ref: 'main' },
        created_at: '2026-03-01T10:00:00Z',
        updated_at: '2026-03-02T10:00:00Z',
      },
    ]),
    listWorkflowRuns: vi.fn(async () => ({
      totalCount: 2,
      runs: [
        {
          id: 1001,
          name: 'CI',
          head_branch: 'main',
          head_sha: 'abcdef1234567890',
          event: 'push',
          status: 'completed',
          conclusion: 'failure',
          run_number: 55,
          run_attempt: 1,
          html_url: 'https://github.com/octo-org/public-api/actions/runs/1001',
          created_at: '2026-03-02T09:00:00Z',
          run_started_at: '2026-03-02T09:00:10Z',
          updated_at: '2026-03-02T09:02:10Z',
        },
        {
          id: 1002,
          name: 'CI',
          head_branch: 'main',
          head_sha: 'abcdef1234567891',
          event: 'push',
          status: 'completed',
          conclusion: 'success',
          run_number: 56,
          run_attempt: 1,
          html_url: 'https://github.com/octo-org/public-api/actions/runs/1002',
          created_at: '2026-03-02T10:00:00Z',
          run_started_at: '2026-03-02T10:00:10Z',
          updated_at: '2026-03-02T10:01:10Z',
        },
      ],
    })),
    getWorkflowRun: vi.fn(async () => ({
      id: 1001,
      name: 'CI',
      head_branch: 'main',
      head_sha: 'abcdef1234567890',
      event: 'push',
      status: 'completed',
      conclusion: 'failure',
      run_number: 55,
      run_attempt: 1,
      html_url: 'https://github.com/octo-org/public-api/actions/runs/1001',
      created_at: '2026-03-02T09:00:00Z',
      run_started_at: '2026-03-02T09:00:10Z',
      updated_at: '2026-03-02T09:02:10Z',
    })),
    listWorkflowJobs: vi.fn(async () => [
      {
        id: 2001,
        name: 'build-and-test',
        status: 'completed',
        conclusion: 'failure',
        started_at: '2026-03-02T09:00:15Z',
        completed_at: '2026-03-02T09:01:45Z',
        html_url: 'https://github.com/octo-org/public-api/actions/runs/1001/job/2001',
        steps: [
          { name: 'Checkout', conclusion: 'success' },
          { name: 'Run tests', conclusion: 'failure' },
        ],
      },
      {
        id: 2002,
        name: 'lint',
        status: 'completed',
        conclusion: 'success',
        started_at: '2026-03-02T09:00:15Z',
        completed_at: '2026-03-02T09:00:45Z',
        html_url: 'https://github.com/octo-org/public-api/actions/runs/1001/job/2002',
        steps: [{ name: 'Lint', conclusion: 'success' }],
      },
    ]),
    downloadJobLogs: vi.fn(
      async () =>
        `${'x'.repeat(1200)}\nFAIL tests/auth.test.ts token=SECRET_CI_TOKEN\n`,
    ),
    ...overrides,
  };
}

describe('GitHub input validators', () => {
  it('validates owner, repo, and branch names strictly', () => {
    expect(validateOwner('octo-org')).toBe('octo-org');
    expect(() => validateOwner('-bad')).toThrowError(AppError);
    expect(() => validateOwner('a/b')).toThrowError(AppError);

    expect(validateRepo('devops-mcp.v2')).toBe('devops-mcp.v2');
    expect(() => validateRepo('..')).toThrowError(AppError);
    expect(() => validateRepo('a/b')).toThrowError(AppError);

    expect(validateBranch('feat/phase-6')).toBe('feat/phase-6');
    expect(() => validateBranch('feat..bad')).toThrowError(AppError);
    expect(() => validateBranch('bad branch')).toThrowError(AppError);
  });
});

describe('GitHubService', () => {
  it('lists authenticated repos with token and public owner repos without token', async () => {
    const authService = new GitHubService({
      token: 'ghp_example_token_placeholder_123456',
      adapter: createMockAdapter(),
    });
    const authRepos = await authService.listRepositories({ type: 'private' });
    expect(authRepos.repositories[0]?.name).toBe('devops-mcp');

    const publicService = new GitHubService({
      defaultOwner: 'octo-org',
      adapter: createMockAdapter(),
    });
    const publicRepos = await publicService.listRepositories({
      nameFilter: 'api',
    });
    expect(publicRepos.repositories.map((r) => r.name)).toEqual(['public-api']);

    const noAuthNoOwner = new GitHubService({ adapter: createMockAdapter() });
    await expect(noAuthNoOwner.listRepositories()).rejects.toMatchObject({
      code: 'CONFIG_ERROR',
    });
  });

  it('enforces GITHUB_ALLOWED_OWNERS and allowUnauthenticated=false', async () => {
    const restricted = new GitHubService({
      allowedOwners: ['allowed-org'],
      adapter: createMockAdapter(),
    });
    await expect(
      restricted.getRepositoryDetails({ owner: 'other-org', repo: 'app' }),
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });

    const authOnly = new GitHubService({
      allowUnauthenticated: false,
      adapter: createMockAdapter(),
    });
    await expect(
      authOnly.getRepositoryDetails({ owner: 'octo-org', repo: 'public-api' }),
    ).rejects.toMatchObject({ code: 'CONFIG_ERROR' });
  });

  it('returns repo details, redacted commits, and pull requests', async () => {
    const service = new GitHubService({
      defaultOwner: 'octo-org',
      adapter: createMockAdapter(),
    });

    const details = await service.getRepositoryDetails({ repo: 'public-api' });
    expect(details).toMatchObject({
      stars: 42,
      forks: 7,
      defaultBranch: 'main',
    });

    const commits = await service.listCommits({
      repo: 'public-api',
      branch: 'main',
    });
    expect(commits.commits[0]?.shortSha).toBe('abcdef1');
    expect(commits.commits[0]?.message).not.toContain('SECRET_COMMIT_TOKEN');

    const prs = await service.listPullRequests({
      repo: 'public-api',
      state: 'open',
    });
    expect(prs.pullRequests[0]).toMatchObject({
      number: 12,
      author: 'bob',
      state: 'open',
    });
  });

  it('filters workflow runs, computes job durations/failed steps, and truncates/redacts logs', async () => {
    const service = new GitHubService({
      defaultOwner: 'octo-org',
      adapter: createMockAdapter(),
    });

    const runs = await service.getWorkflowRuns({
      repo: 'public-api',
      status: 'completed',
      conclusion: 'failure',
      branch: 'main',
    });
    expect(runs.runs.map((r) => r.id)).toEqual([1001]);

    const details = await service.getWorkflowDetails({
      repo: 'public-api',
      runId: 1001,
    });
    expect(details.run.durationSeconds).toBe(120);
    expect(details.jobs[0]).toMatchObject({
      id: 2001,
      durationSeconds: 90,
      failedSteps: ['Run tests'],
    });

    const logs = await service.getWorkflowLogs({
      repo: 'public-api',
      runId: 1001,
      maxBytes: 1_024,
    });
    expect(logs.jobs).toHaveLength(1);
    expect(logs.truncated).toBe(true);
    expect(logs.totalBytesReturned).toBeLessThanOrEqual(1_024);
    expect(logs.jobs[0]?.logs).toContain('FAIL tests/auth.test.ts');
    expect(logs.jobs[0]?.logs).not.toContain('SECRET_CI_TOKEN');
  });

  it('maps 401, 403 permission, 403/429 rate limits, 404, and timeouts without leaking tokens', async () => {
    const token = 'ghp_super_secret_token_never_leak_999';

    const authFail = new GitHubService({
      token,
      defaultOwner: 'octo-org',
      adapter: createMockAdapter({
        getRepository: vi.fn(async () => {
          const err = new Error(`Bad credentials for ${token}`) as Error & {
            status: number;
          };
          err.status = 401;
          throw err;
        }),
      }),
    });
    await expect(
      authFail.getRepositoryDetails({ repo: 'public-api' }),
    ).rejects.toSatisfy((error: unknown) => {
      return (
        error instanceof AppError &&
        error.code === 'PERMISSION_DENIED' &&
        !error.toPublicMessage().includes(token)
      );
    });

    const rateLimited = new GitHubService({
      defaultOwner: 'octo-org',
      adapter: createMockAdapter({
        getRepository: vi.fn(async () => {
          const err = new Error('API rate limit exceeded') as Error & {
            status: number;
            response: { headers: Record<string, string> };
          };
          err.status = 403;
          err.response = {
            headers: {
              'x-ratelimit-remaining': '0',
              'retry-after': '60',
            },
          };
          throw err;
        }),
      }),
    });
    await expect(
      rateLimited.getRepositoryDetails({ repo: 'public-api' }),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof AppError &&
        error.code === 'DEPENDENCY_UNAVAILABLE' &&
        error.toPublicMessage().includes('60 seconds'),
    );

    const denied = new GitHubService({
      defaultOwner: 'octo-org',
      adapter: createMockAdapter({
        getRepository: vi.fn(async () => {
          const err = new Error('Resource not accessible') as Error & {
            status: number;
          };
          err.status = 403;
          throw err;
        }),
      }),
    });
    await expect(
      denied.getRepositoryDetails({ repo: 'public-api' }),
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });

    const notFound = new GitHubService({
      defaultOwner: 'octo-org',
      adapter: createMockAdapter({
        getRepository: vi.fn(async () => {
          const err = new Error('Not Found') as Error & { status: number };
          err.status = 404;
          throw err;
        }),
      }),
    });
    await expect(
      notFound.getRepositoryDetails({ repo: 'missing' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const timeoutService = new GitHubService({
      defaultOwner: 'octo-org',
      timeoutMs: 25,
      adapter: createMockAdapter({
        getRepository: () => new Promise(() => undefined),
      }),
    });
    await expect(
      timeoutService.getRepositoryDetails({ repo: 'slow' }),
    ).rejects.toThrowError(/Timed out/);
  });
});
