import type { McpServer } from '@modelcontextprotocol/server';
import type { Logger } from 'pino';
import type { AuditService } from '../../security/audit.js';
import type { PermissionService } from '../../security/permissions.js';
import type { DockerService } from '../../services/docker.service.js';
import type { GitHubService } from '../../services/github.service.js';
import type { HealthService } from '../../services/health.service.js';
import type { LogsService } from '../../services/logs.service.js';
import { redactLogMessage } from '../../services/logs.service.js';
import type { SystemService } from '../../services/system.service.js';
import { AppError } from '../../utils/errors.js';

export const MAX_RESOURCE_BYTES = 32_768;

export interface InfrastructureResourcesDeps {
  systemService: SystemService;
  dockerService: DockerService;
  healthService: HealthService;
  logsService: LogsService;
  githubService: GitHubService;
  auditService: AuditService;
  permissionService: PermissionService;
  logger: Logger;
}

function safePublicReason(error: unknown): string {
  if (error instanceof AppError) {
    return error.toPublicMessage();
  }
  return 'Resource data is currently unavailable.';
}

function buildResourceResponse(uri: URL, payload: unknown) {
  let serialized = redactLogMessage(JSON.stringify(payload));
  if (Buffer.byteLength(serialized, 'utf8') > MAX_RESOURCE_BYTES) {
    const previewBudget = Math.max(256, MAX_RESOURCE_BYTES - 512);
    const preview = Buffer.from(serialized, 'utf8')
      .subarray(0, previewBudget)
      .toString('utf8');
    serialized = JSON.stringify({
      truncated: true,
      maxBytes: MAX_RESOURCE_BYTES,
      message: 'Resource output exceeded size limit and was truncated.',
      preview,
      timestamp: new Date().toISOString(),
    });
  }

  return {
    contents: [
      {
        uri: uri.href,
        mimeType: 'application/json',
        text: serialized,
      },
    ],
  };
}

function buildUnavailableResponse(uri: URL, resource: string, error: unknown) {
  return buildResourceResponse(uri, {
    available: false,
    resource,
    reason: safePublicReason(error),
    timestamp: new Date().toISOString(),
  });
}

export function registerInfrastructureResources(
  server: McpServer,
  deps: InfrastructureResourcesDeps,
): void {
  server.registerResource(
    'system-overview',
    'system://overview',
    {
      title: 'System Overview',
      description:
        'Read-only snapshot of host CPU, memory, disk, and operating system metrics (partial results returned on individual source failure).',
      mimeType: 'application/json',
    },
    async (uri) => {
      try {
        const snapshot = await deps.systemService.getSystemMetrics();
        return buildResourceResponse(uri, {
          available: true,
          ...snapshot,
        });
      } catch (error) {
        deps.logger.warn({ err: error, uri: uri.href }, 'Resource read failed');
        return buildUnavailableResponse(uri, 'system://overview', error);
      }
    },
  );

  server.registerResource(
    'docker-containers',
    'docker://containers',
    {
      title: 'Docker Containers',
      description:
        'Read-only summary of up to 25 running and stopped Docker containers without sensitive environment or socket configuration.',
      mimeType: 'application/json',
    },
    async (uri) => {
      try {
        const result = await deps.dockerService.listContainers({
          status: 'all',
          limit: 25,
          offset: 0,
        });
        return buildResourceResponse(uri, {
          available: true,
          ...result,
        });
      } catch (error) {
        deps.logger.warn({ err: error, uri: uri.href }, 'Resource read failed');
        return buildUnavailableResponse(uri, 'docker://containers', error);
      }
    },
  );

  server.registerResource(
    'health-services',
    'health://services',
    {
      title: 'Monitored Service Health',
      description:
        'Read-only inventory of configured monitored HTTP/HTTPS services, latest health states, aggregate summary, and recent failures.',
      mimeType: 'application/json',
    },
    async (uri) => {
      try {
        const [listing, summary] = await Promise.all([
          Promise.resolve(deps.healthService.listServices({ includeDisabled: true })),
          deps.healthService.getSummary({ checkNow: false }),
        ]);
        return buildResourceResponse(uri, {
          available: true,
          summary,
          services: listing.services,
          timestamp: listing.timestamp,
        });
      } catch (error) {
        deps.logger.warn({ err: error, uri: uri.href }, 'Resource read failed');
        return buildUnavailableResponse(uri, 'health://services', error);
      }
    },
  );

  server.registerResource(
    'logs-recent-errors',
    'logs://recent-errors',
    {
      title: 'Recent Log Errors',
      description:
        'Read-only, secret-redacted view of recent ERROR and FATAL logs, repeated error groups, spike findings, and correlated events.',
      mimeType: 'application/json',
    },
    async (uri) => {
      try {
        const result = await deps.logsService.getRecentErrors({
          limit: 15,
          groupLimit: 10,
        });
        return buildResourceResponse(uri, {
          available: true,
          ...result,
        });
      } catch (error) {
        deps.logger.warn({ err: error, uri: uri.href }, 'Resource read failed');
        return buildUnavailableResponse(uri, 'logs://recent-errors', error);
      }
    },
  );

  server.registerResource(
    'github-repositories',
    'github://repositories',
    {
      title: 'GitHub Repositories',
      description:
        'Read-only listing of up to 20 accessible GitHub repositories for the configured owner or authenticated token.',
      mimeType: 'application/json',
    },
    async (uri) => {
      try {
        const result = await deps.githubService.listRepositories({
          page: 1,
          perPage: 20,
        });
        return buildResourceResponse(uri, {
          available: true,
          ...result,
        });
      } catch (error) {
        deps.logger.warn({ err: error, uri: uri.href }, 'Resource read failed');
        return buildUnavailableResponse(uri, 'github://repositories', error);
      }
    },
  );

  server.registerResource(
    'github-workflows',
    'github://workflows',
    {
      title: 'GitHub Actions Workflows',
      description:
        'Read-only overview of recent GitHub Actions workflow runs across up to 3 accessible repositories (max 5 runs per repo).',
      mimeType: 'application/json',
    },
    async (uri) => {
      try {
        const repoList = await deps.githubService.listRepositories({
          page: 1,
          perPage: 3,
        });
        const warnings: string[] = [];
        const repositories: Array<{
          repository: string;
          totalCount: number;
          runs: unknown[];
        }> = [];
        let totalRuns = 0;

        for (const repo of repoList.repositories) {
          try {
            const runsRes = await deps.githubService.getWorkflowRuns({
              owner: repo.owner,
              repo: repo.name,
              page: 1,
              perPage: 5,
            });
            repositories.push({
              repository: runsRes.repository,
              totalCount: runsRes.totalCount,
              runs: runsRes.runs,
            });
            totalRuns += runsRes.runs.length;
          } catch (error) {
            warnings.push(
              `Failed to load workflows for "${repo.fullName}": ${safePublicReason(error)}`,
            );
          }
        }

        return buildResourceResponse(uri, {
          available: true,
          repositories,
          totalRuns,
          warnings,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        deps.logger.warn({ err: error, uri: uri.href }, 'Resource read failed');
        return buildUnavailableResponse(uri, 'github://workflows', error);
      }
    },
  );

  server.registerResource(
    'audit-recent',
    'audit://recent',
    {
      title: 'Recent Audit Events',
      description:
        'Read-only view of up to 25 recent redacted MCP audit records alongside the non-secret permission policy summary.',
      mimeType: 'application/json',
    },
    async (uri) => {
      try {
        const records = deps.auditService.getRecent({ limit: 25 });
        return buildResourceResponse(uri, {
          available: true,
          policy: deps.permissionService.describePolicy(),
          count: records.length,
          records,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        deps.logger.warn({ err: error, uri: uri.href }, 'Resource read failed');
        return buildUnavailableResponse(uri, 'audit://recent', error);
      }
    },
  );
}
