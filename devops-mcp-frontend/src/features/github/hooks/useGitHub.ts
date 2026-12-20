import { useQuery } from "@tanstack/react-query";
import type { RefreshIntervalOption } from "@/features/system/types/system.types";
import { apiGet, ApiError } from "@/services/api-client";
import type {
  RepoSort,
  RepoTypeFilter,
  RepositoryDetails,
  RepositoryListResult,
  SortDirection,
  WorkflowDetailsResult,
  WorkflowLogsResult,
  WorkflowRunsResult,
  WorkflowStatusFilter,
} from "../types/github.types";

function shouldRetryGitHub(count: number, error: unknown): boolean {
  if (error instanceof ApiError) {
    if (
      error.code === "CONFIG_ERROR" ||
      error.code === "PERMISSION_DENIED" ||
      error.status === 401 ||
      error.status === 403 ||
      error.status === 404 ||
      error.status === 429 ||
      error.message.toLowerCase().includes("rate limit")
    ) {
      return false;
    }
  }
  return count < 1;
}

export interface ListRepositoriesParams {
  owner?: string;
  type: RepoTypeFilter;
  sort: RepoSort;
  direction: SortDirection;
  nameFilter?: string;
  page: number;
  perPage: number;
}

export function useGitHubRepositories(
  params: ListRepositoriesParams,
  refetchIntervalMs: RefreshIntervalOption,
) {
  return useQuery({
    queryKey: ["github", "repositories", params],
    queryFn: ({ signal }) =>
      apiGet<RepositoryListResult>("/api/v1/github/repositories", {
        query: {
          owner: params.owner || undefined,
          type: params.owner ? undefined : params.type,
          sort: params.sort,
          direction: params.direction,
          nameFilter: params.nameFilter || undefined,
          page: params.page,
          perPage: params.perPage,
        },
        signal,
      }),
    staleTime: 30_000,
    refetchInterval: (query) => {
      if (refetchIntervalMs <= 0) return false;
      // Stop polling automatically when unconfigured, unauthorized, or rate limited.
      if (query.state.status === "error") {
        const err = query.state.error;
        if (
          err instanceof ApiError &&
          (err.code === "CONFIG_ERROR" ||
            err.code === "PERMISSION_DENIED" ||
            err.message.toLowerCase().includes("rate limit"))
        ) {
          return false;
        }
      }
      return refetchIntervalMs;
    },
    refetchOnWindowFocus: false,
    retry: shouldRetryGitHub,
  });
}

export function useGitHubRepositoryDetails(
  owner: string | null,
  repo: string | null,
) {
  return useQuery({
    queryKey: ["github", "repository", owner, repo],
    queryFn: ({ signal }) =>
      apiGet<RepositoryDetails>(
        `/api/v1/github/repositories/${encodeURIComponent(owner!)}/${encodeURIComponent(repo!)}`,
        { signal },
      ),
    enabled: owner !== null && repo !== null,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: shouldRetryGitHub,
  });
}

export interface ListWorkflowRunsParams {
  owner: string | null;
  repo: string | null;
  status?: WorkflowStatusFilter;
  branch?: string;
  page: number;
  perPage: number;
}

export function useGitHubWorkflowRuns(
  params: ListWorkflowRunsParams,
  refetchIntervalMs: RefreshIntervalOption,
) {
  return useQuery({
    queryKey: ["github", "workflows", params],
    queryFn: ({ signal }) =>
      apiGet<WorkflowRunsResult>(
        `/api/v1/github/repositories/${encodeURIComponent(params.owner!)}/${encodeURIComponent(params.repo!)}/workflows`,
        {
          query: {
            status: params.status || undefined,
            branch: params.branch || undefined,
            page: params.page,
            perPage: params.perPage,
          },
          signal,
        },
      ),
    enabled: params.owner !== null && params.repo !== null,
    staleTime: 20_000,
    refetchInterval: (query) => {
      if (refetchIntervalMs <= 0) return false;
      if (query.state.status === "error") return false;
      return refetchIntervalMs;
    },
    refetchOnWindowFocus: false,
    retry: shouldRetryGitHub,
  });
}

export function useGitHubWorkflowDetails(
  owner: string | null,
  repo: string | null,
  runId: number | null,
) {
  return useQuery({
    queryKey: ["github", "workflow-details", owner, repo, runId],
    queryFn: ({ signal }) =>
      apiGet<WorkflowDetailsResult>(
        `/api/v1/github/repositories/${encodeURIComponent(owner!)}/${encodeURIComponent(repo!)}/workflows/${runId!}`,
        { signal },
      ),
    enabled: owner !== null && repo !== null && runId !== null,
    staleTime: 15_000,
    refetchOnWindowFocus: false,
    retry: shouldRetryGitHub,
  });
}

export function useGitHubWorkflowLogs(
  owner: string | null,
  repo: string | null,
  runId: number | null,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["github", "workflow-logs", owner, repo, runId],
    queryFn: ({ signal }) =>
      apiGet<WorkflowLogsResult>(
        `/api/v1/github/repositories/${encodeURIComponent(owner!)}/${encodeURIComponent(repo!)}/workflows/${runId!}/logs`,
        {
          query: { maxBytes: 32_768 },
          signal,
        },
      ),
    enabled: owner !== null && repo !== null && runId !== null && enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}
