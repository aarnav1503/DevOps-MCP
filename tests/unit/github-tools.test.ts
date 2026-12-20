import { Writable } from 'node:stream';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { describe, expect, it, vi } from 'vitest';
import { createMcpServer } from '../../src/mcp/server.js';
import {
  GitHubService,
  type GitHubClientAdapter,
} from '../../src/services/github.service.js';
import { createLogger } from '../../src/utils/logger.js';

function createSilentLogger() {
  return createLogger({
    level: 'silent',
    destination: new Writable({
      write(_chunk, _encoding, callback) {
        callback();
      },
    }),
  });
}

function createAdapter(): GitHubClientAdapter {
  return {
    listReposForAuthenticatedUser: vi.fn(async () => []),
    listReposForOwner: vi.fn(async () => [
      {
        name: 'app',
        full_name: 'octo/app',
        owner: { login: 'octo' },
        visibility: 'public',
        private: false,
        default_branch: 'main',
        html_url: 'https://github.com/octo/app',
      },
    ]),
    getRepository: vi.fn(async () => ({
      name: 'app',
      full_name: 'octo/app',
      owner: { login: 'octo' },
      visibility: 'public',
      private: false,
      default_branch: 'main',
      stargazers_count: 10,
      forks_count: 2,
      open_issues_count: 1,
      archived: false,
      html_url: 'https://github.com/octo/app',
    })),
    listCommits: vi.fn(async () => [
      {
        sha: '1234567890abcdef',
        html_url: 'https://github.com/octo/app/commit/1234567',
        author: { login: 'dev' },
        commit: { message: 'init', author: { date: '2026-03-01T00:00:00Z' } },
      },
    ]),
    listPullRequests: vi.fn(async () => [
      {
        number: 1,
        title: 'PR 1',
        state: 'open',
        html_url: 'https://github.com/octo/app/pull/1',
        user: { login: 'dev' },
      },
    ]),
    listWorkflowRuns: vi.fn(async () => ({
      totalCount: 1,
      runs: [
        {
          id: 500,
          name: 'Build',
          status: 'completed',
          conclusion: 'failure',
          html_url: 'https://github.com/octo/app/actions/runs/500',
        },
      ],
    })),
    getWorkflowRun: vi.fn(async () => ({
      id: 500,
      name: 'Build',
      status: 'completed',
      conclusion: 'failure',
      html_url: 'https://github.com/octo/app/actions/runs/500',
    })),
    listWorkflowJobs: vi.fn(async () => [
      {
        id: 600,
        name: 'test',
        status: 'completed',
        conclusion: 'failure',
        steps: [{ name: 'vitest', conclusion: 'failure' }],
      },
    ]),
    downloadJobLogs: vi.fn(async () => 'FAIL password=HIDDEN_PW\n'),
  };
}

describe('GitHub MCP tools', () => {
  it('registers and executes all 7 read-only GitHub tools', async () => {
    const logger = createSilentLogger();
    const githubService = new GitHubService({
      defaultOwner: 'octo',
      adapter: createAdapter(),
      logger,
    });
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'stdio',
      enableMutations: false,
      githubConfigured: false,
      logger,
      githubService,
    });

    const client = new Client({ name: 'github-tools-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const { tools } = await client.listTools();
      for (const name of [
        'list_repositories',
        'get_repository_details',
        'list_commits',
        'list_pull_requests',
        'get_workflow_runs',
        'get_workflow_details',
        'get_workflow_logs',
      ]) {
        const tool = tools.find((entry) => entry.name === name);
        expect(tool).toBeDefined();
        expect(tool?.annotations?.readOnlyHint).toBe(true);
        expect(tool?.annotations?.destructiveHint).toBe(false);
      }

      expect(
        (await client.callTool({ name: 'list_repositories', arguments: {} }))
          .isError,
      ).toBeFalsy();
      expect(
        (
          await client.callTool({
            name: 'get_repository_details',
            arguments: { repo: 'app' },
          })
        ).isError,
      ).toBeFalsy();
      expect(
        (
          await client.callTool({
            name: 'list_commits',
            arguments: { repo: 'app' },
          })
        ).isError,
      ).toBeFalsy();
      expect(
        (
          await client.callTool({
            name: 'list_pull_requests',
            arguments: { repo: 'app' },
          })
        ).isError,
      ).toBeFalsy();
      expect(
        (
          await client.callTool({
            name: 'get_workflow_runs',
            arguments: { repo: 'app' },
          })
        ).isError,
      ).toBeFalsy();
      expect(
        (
          await client.callTool({
            name: 'get_workflow_details',
            arguments: { repo: 'app', runId: 500 },
          })
        ).isError,
      ).toBeFalsy();

      const logsRes = await client.callTool({
        name: 'get_workflow_logs',
        arguments: { repo: 'app', runId: 500 },
      });
      expect(logsRes.isError).toBeFalsy();
      expect(JSON.stringify(logsRes.structuredContent)).not.toContain(
        'HIDDEN_PW',
      );
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });

  it('rejects invalid owner/repo/runId parameters safely', async () => {
    const logger = createSilentLogger();
    const server = createMcpServer({
      nodeEnv: 'test',
      transport: 'http',
      enableMutations: false,
      githubConfigured: false,
      logger,
      githubService: new GitHubService({ adapter: createAdapter(), logger }),
    });

    const client = new Client({ name: 'github-tools-err', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      expect(
        (
          await client.callTool({
            name: 'get_repository_details',
            arguments: { owner: '../evil', repo: 'app' },
          })
        ).isError,
      ).toBe(true);

      expect(
        (
          await client.callTool({
            name: 'get_workflow_details',
            arguments: { owner: 'octo', repo: 'app', runId: -1 },
          })
        ).isError,
      ).toBe(true);
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });
});
