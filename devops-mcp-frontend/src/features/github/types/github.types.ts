/**
 * Exact TypeScript types mirroring the verified backend GitHub REST API:
 *   GET /api/v1/github/repositories
 *   GET /api/v1/github/repositories/:owner/:repo
 *   GET /api/v1/github/repositories/:owner/:repo/workflows
 *   GET /api/v1/github/repositories/:owner/:repo/workflows/:runId
 *   GET /api/v1/github/repositories/:owner/:repo/workflows/:runId/logs
 */

export type RepoTypeFilter = "all" | "owner" | "public" | "private" | "member";
export type RepoSort = "created" | "updated" | "pushed" | "full_name";
export type SortDirection = "asc" | "desc";

export type WorkflowStatusFilter =
  | "completed"
  | "action_required"
  | "cancelled"
  | "failure"
  | "neutral"
  | "skipped"
  | "stale"
  | "success"
  | "timed_out"
  | "in_progress"
  | "queued"
  | "requested"
  | "waiting"
  | "pending";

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

export interface RepositoryListResult {
  owner: string | null;
  repositories: RepositorySummary[];
  pagination: {
    page: number;
    perPage: number;
    returned: number;
    hasMore: boolean;
  };
  timestamp: string;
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
  timestamp: string;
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

export interface WorkflowRunsResult {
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

export type GitHubConnectionState =
  | "checking"
  | "connected"
  | "not_configured"
  | "unauthorized"
  | "rate_limited"
  | "backend_unreachable"
  | "connection_error"
  | "unknown";
