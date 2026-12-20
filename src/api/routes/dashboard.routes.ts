import type { FastifyInstance } from 'fastify';
import { AppError } from '../../utils/errors.js';
import { executeApiOperation, type ApiDeps } from '../http-helpers.js';

function safeSectionError(error: unknown): string {
  if (error instanceof AppError) {
    return error.toPublicMessage();
  }
  return 'Service data is currently unavailable.';
}

export async function registerDashboardRoutes(
  app: FastifyInstance,
  deps: ApiDeps,
): Promise<void> {
  app.get('/overview', (request, reply) =>
    executeApiOperation(
      deps,
      request,
      reply,
      { category: 'status', operation: 'dashboard.overview' },
      async () => {
        const allowedCategories = new Set(
          deps.permissionService.describePolicy().allowedCategories,
        );
        const errors: Record<string, string> = {};

        const [
          systemResult,
          dockerResult,
          healthResult,
          logsResult,
          githubResult,
        ] = await Promise.allSettled([
          allowedCategories.has('system')
            ? deps.systemService.getSystemMetrics()
            : Promise.reject(
                new AppError({
                  code: 'PERMISSION_DENIED',
                  message: 'System category is disabled by security policy.',
                  expose: true,
                }),
              ),
          allowedCategories.has('docker')
            ? deps.dockerService.listContainers({ status: 'all', limit: 100 })
            : Promise.reject(
                new AppError({
                  code: 'PERMISSION_DENIED',
                  message: 'Docker category is disabled by security policy.',
                  expose: true,
                }),
              ),
          allowedCategories.has('health')
            ? Promise.all([
                deps.healthService.getSummary({ checkNow: false }),
                Promise.resolve(
                  deps.healthService.listServices({ includeDisabled: true }),
                ),
              ])
            : Promise.reject(
                new AppError({
                  code: 'PERMISSION_DENIED',
                  message: 'Health category is disabled by security policy.',
                  expose: true,
                }),
              ),
          allowedCategories.has('logs')
            ? Promise.all([
                deps.logsService.getRecentErrors({ limit: 5, groupLimit: 5 }),
                deps.logsService.getLogSummary({ topErrorsLimit: 5 }),
              ])
            : Promise.reject(
                new AppError({
                  code: 'PERMISSION_DENIED',
                  message: 'Logs category is disabled by security policy.',
                  expose: true,
                }),
              ),
          allowedCategories.has('github')
            ? (async () => {
                const repos = await deps.githubService.listRepositories({
                  page: 1,
                  perPage: 3,
                });
                const workflows = await Promise.all(
                  repos.repositories.map(async (repo) => {
                    try {
                      const runs = await deps.githubService.getWorkflowRuns({
                        owner: repo.owner,
                        repo: repo.name,
                        page: 1,
                        perPage: 3,
                      });
                      return {
                        repository: runs.repository,
                        totalCount: runs.totalCount,
                        runs: runs.runs,
                      };
                    } catch {
                      return {
                        repository: repo.fullName,
                        totalCount: 0,
                        runs: [],
                      };
                    }
                  }),
                );
                return {
                  repositories: repos.repositories,
                  workflows,
                };
              })()
            : Promise.reject(
                new AppError({
                  code: 'PERMISSION_DENIED',
                  message: 'GitHub category is disabled by security policy.',
                  expose: true,
                }),
              ),
        ]);

        const system =
          systemResult.status === 'fulfilled' ? systemResult.value : null;
        if (systemResult.status === 'rejected') {
          errors['system'] = safeSectionError(systemResult.reason);
        }

        let docker: {
          counts: {
            total: number;
            running: number;
            exited: number;
            paused: number;
            other: number;
          };
          containers: unknown[];
        } | null = null;
        if (dockerResult.status === 'fulfilled') {
          const all = dockerResult.value.containers;
          let running = 0;
          let exited = 0;
          let paused = 0;
          let other = 0;
          for (const container of all) {
            const state = container.state.toLowerCase();
            if (state === 'running') running++;
            else if (state === 'exited') exited++;
            else if (state === 'paused') paused++;
            else other++;
          }
          docker = {
            counts: {
              total: dockerResult.value.pagination.total,
              running,
              exited,
              paused,
              other,
            },
            containers: all.slice(0, 10),
          };
        } else {
          errors['docker'] = safeSectionError(dockerResult.reason);
        }

        const health =
          healthResult.status === 'fulfilled'
            ? {
                summary: healthResult.value[0],
                services: healthResult.value[1].services,
              }
            : null;
        if (healthResult.status === 'rejected') {
          errors['health'] = safeSectionError(healthResult.reason);
        }

        const logs =
          logsResult.status === 'fulfilled'
            ? {
                recentErrors: logsResult.value[0],
                summary: logsResult.value[1],
              }
            : null;
        if (logsResult.status === 'rejected') {
          errors['logs'] = safeSectionError(logsResult.reason);
        }

        const github =
          githubResult.status === 'fulfilled' ? githubResult.value : null;
        if (githubResult.status === 'rejected') {
          errors['github'] = safeSectionError(githubResult.reason);
        }

        const partial =
          Object.keys(errors).length > 0 || Boolean(system?.partial);

        let overallStatus: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
        if (health?.summary.overallState === 'unhealthy') {
          overallStatus = 'unhealthy';
        } else if (
          partial ||
          health?.summary.overallState === 'degraded' ||
          (logs?.summary.countsBySeverity.FATAL ?? 0) > 0
        ) {
          overallStatus = 'degraded';
        }

        return {
          partial,
          overallStatus,
          system,
          docker,
          health,
          logs,
          github,
          errors,
          timestamp: new Date().toISOString(),
        };
      },
    ),
  );
}
