import {
  AlertTriangle,
  GitBranch,
  GitFork,
  PlayCircle,
  RotateCcw,
  Star,
} from "lucide-react";
import { useMemo, useState } from "react";
import { ErrorState } from "@/components/ui/ErrorState";
import { useDebouncedValue } from "@/features/logs/hooks/useLogs";
import type { RefreshIntervalOption } from "@/features/system/types/system.types";
import { GitHubConnectionStatus } from "./components/GitHubConnectionStatus";
import { GitHubFilters } from "./components/GitHubFilters";
import { GitHubHeader } from "./components/GitHubHeader";
import { GitHubSummaryCards } from "./components/GitHubSummaryCards";
import { RepositoryTable } from "./components/RepositoryTable";
import { WorkflowRunDetails } from "./components/WorkflowRunDetails";
import { WorkflowRunsTable } from "./components/WorkflowRunsTable";
import {
  useGitHubRepositories,
  useGitHubRepositoryDetails,
  useGitHubWorkflowRuns,
} from "./hooks/useGitHub";
import type {
  GitHubConnectionState,
  RepoSort,
  RepoTypeFilter,
  RepositorySummary,
  SortDirection,
  WorkflowRunSummary,
  WorkflowStatusFilter,
} from "./types/github.types";
import {
  classifyGitHubError,
  summarizeWorkflowRuns,
} from "./utils/github.utils";

const REPOS_PER_PAGE = 25;
const RUNS_PER_PAGE = 25;

function GitHubSkeleton() {
  return (
    <div aria-label="Loading GitHub integration" className="space-y-5">
      <div className="h-20 animate-pulse rounded-card border border-border bg-surface" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-24 animate-pulse rounded-card border border-border bg-surface"
          />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-card border border-border bg-surface" />
    </div>
  );
}

export default function GitHubPage() {
  // Default to 60s to conserve GitHub API quota.
  const [refreshInterval, setRefreshInterval] = useState<RefreshIntervalOption>(60_000);

  // Repository query state
  const [ownerInput, setOwnerInput] = useState("");
  const [activeOwner, setActiveOwner] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [typeFilter, setTypeFilter] = useState<RepoTypeFilter>("all");
  const [languageFilter, setLanguageFilter] = useState("");
  const [sort, setSort] = useState<RepoSort>("updated");
  const [direction, setDirection] = useState<SortDirection>("desc");
  const [repoPage, setRepoPage] = useState(1);

  // Selected repository & workflow run state
  const [selectedRepo, setSelectedRepo] = useState<RepositorySummary | null>(null);
  const [workflowStatusFilter, setWorkflowStatusFilter] = useState<
    WorkflowStatusFilter | ""
  >("");
  const [branchInput, setBranchInput] = useState("");
  const [runsPage, setRunsPage] = useState(1);
  const [selectedRun, setSelectedRun] = useState<WorkflowRunSummary | null>(null);

  const debouncedName = useDebouncedValue(nameInput.trim(), 300);
  const debouncedBranch = useDebouncedValue(branchInput.trim(), 300);

  const reposQuery = useGitHubRepositories(
    {
      owner: activeOwner || undefined,
      type: typeFilter,
      sort,
      direction,
      nameFilter: debouncedName || undefined,
      page: repoPage,
      perPage: REPOS_PER_PAGE,
    },
    refreshInterval,
  );

  const repoDetailsQuery = useGitHubRepositoryDetails(
    selectedRepo?.owner ?? null,
    selectedRepo?.name ?? null,
  );

  const runsQuery = useGitHubWorkflowRuns(
    {
      owner: selectedRepo?.owner ?? null,
      repo: selectedRepo?.name ?? null,
      status: workflowStatusFilter || undefined,
      branch: debouncedBranch || undefined,
      page: runsPage,
      perPage: RUNS_PER_PAGE,
    },
    refreshInterval,
  );

  const reposData = reposQuery.data?.data ?? null;
  const repoDetails = repoDetailsQuery.data?.data ?? null;
  const runsData = runsQuery.data?.data ?? null;

  const classifiedError = reposQuery.isError
    ? classifyGitHubError(reposQuery.error)
    : null;

  let connectionState: GitHubConnectionState = "checking";
  if (reposQuery.isSuccess) {
    connectionState = "connected";
  } else if (classifiedError) {
    connectionState = classifiedError.state;
  }

  const availableLanguages = useMemo(() => {
    const set = new Set<string>();
    for (const repo of reposData?.repositories ?? []) {
      if (repo.language) set.add(repo.language);
    }
    return [...set].sort();
  }, [reposData]);

  const visibleRepositories = useMemo(() => {
    const list = reposData?.repositories ?? [];
    if (!languageFilter) return list;
    return list.filter((repo) => repo.language === languageFilter);
  }, [reposData, languageFilter]);

  const runStats = useMemo(() => {
    if (!runsData) return null;
    return summarizeWorkflowRuns(runsData.runs);
  }, [runsData]);

  const handleSelectRepo = (repo: RepositorySummary) => {
    setSelectedRepo(repo);
    setWorkflowStatusFilter("");
    setBranchInput("");
    setRunsPage(1);
    setSelectedRun(null);
  };

  const handleResetRepoFilters = () => {
    setNameInput("");
    setTypeFilter("all");
    setLanguageFilter("");
    setSort("updated");
    setDirection("desc");
    setRepoPage(1);
  };

  const handleApplyOwner = (event: React.FormEvent) => {
    event.preventDefault();
    setActiveOwner(ownerInput.trim());
    setRepoPage(1);
    setSelectedRepo(null);
    setSelectedRun(null);
  };

  const handleRefresh = () => {
    void reposQuery.refetch();
    if (selectedRepo) {
      void repoDetailsQuery.refetch();
      void runsQuery.refetch();
    }
  };

  const hasRepoFilters =
    nameInput.trim().length > 0 ||
    typeFilter !== "all" ||
    languageFilter.length > 0 ||
    sort !== "updated" ||
    direction !== "desc";

  const hasWorkflowFilters =
    workflowStatusFilter !== "" || branchInput.trim().length > 0;

  const isFetchingAny =
    reposQuery.isFetching || repoDetailsQuery.isFetching || runsQuery.isFetching;

  const latestUpdatedAt = Math.max(
    reposQuery.dataUpdatedAt,
    runsQuery.dataUpdatedAt,
    repoDetailsQuery.dataUpdatedAt,
  );
  const lastUpdatedIso =
    latestUpdatedAt > 0 ? new Date(latestUpdatedAt).toISOString() : null;

  return (
    <div className="space-y-5">
      <GitHubHeader
        lastUpdatedIso={lastUpdatedIso}
        isFetching={isFetchingAny}
        refreshInterval={refreshInterval}
        onChangeRefreshInterval={setRefreshInterval}
        onRefresh={handleRefresh}
      />

      {reposQuery.isPending ? (
        <GitHubSkeleton />
      ) : (
        <>
          <GitHubConnectionStatus
            state={connectionState}
            message={classifiedError?.message}
            ownerScope={reposData?.owner ?? (activeOwner || null)}
            retryAfterSeconds={classifiedError?.retryAfterSeconds ?? null}
          />

          <GitHubSummaryCards
            repoReturnedCount={reposData ? reposData.repositories.length : null}
            repoHasMore={reposData?.pagination.hasMore ?? false}
            selectedRepoName={selectedRepo?.fullName ?? null}
            workflowTotalCount={runsData ? runsData.totalCount : null}
            runStats={runStats}
            loadedRunCount={runsData?.runs.length ?? 0}
          />

          {/* Repository Explorer */}
          <section
            aria-label="Repository explorer"
            className="rounded-card border border-border bg-surface p-5 shadow-card"
          >
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Repositories</h2>
                <p className="mt-0.5 text-xs text-secondary-foreground">
                  Select a repository to inspect metadata and GitHub Actions workflow runs.
                </p>
              </div>

              <form onSubmit={handleApplyOwner} className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="Public GitHub owner filter"
                  value={ownerInput}
                  onChange={(event) => setOwnerInput(event.target.value)}
                  placeholder="Owner / org (optional)"
                  maxLength={39}
                  className="h-8 w-44 rounded-control border border-border bg-surface px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
                <button
                  type="submit"
                  className="inline-flex h-8 items-center rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-foreground hover:bg-background"
                >
                  Apply
                </button>
                {activeOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setOwnerInput("");
                      setActiveOwner("");
                      setRepoPage(1);
                      setSelectedRepo(null);
                    }}
                    className="inline-flex h-8 items-center rounded-control px-2 text-xs text-secondary-foreground hover:text-foreground"
                  >
                    Clear
                  </button>
                )}
              </form>
            </div>

            {reposQuery.isError ? (
              connectionState === "not_configured" ? (
                <div className="flex flex-col items-center justify-center rounded-control border border-dashed border-border bg-background/40 px-6 py-10 text-center">
                  <GitBranch
                    className="mb-2 h-6 w-6 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-foreground">
                    GitHub integration is not configured
                  </p>
                  <p className="mt-1 max-w-lg text-xs text-secondary-foreground">
                    Configure <code className="font-mono">GITHUB_TOKEN</code> (and optionally{" "}
                    <code className="font-mono">GITHUB_OWNER</code>) on the backend server to list
                    authenticated repositories. Never enter tokens in the browser. You may still
                    enter a public owner name above if unauthenticated access is enabled on the
                    backend.
                  </p>
                </div>
              ) : (
                <ErrorState error={reposQuery.error} onRetry={handleRefresh} />
              )
            ) : (
              <>
                <GitHubFilters
                  nameFilter={nameInput}
                  onChangeNameFilter={(value) => {
                    setNameInput(value);
                    setRepoPage(1);
                  }}
                  typeFilter={typeFilter}
                  onChangeTypeFilter={(value) => {
                    setTypeFilter(value);
                    setRepoPage(1);
                  }}
                  hasOwnerOverride={activeOwner.length > 0}
                  languageFilter={languageFilter}
                  availableLanguages={availableLanguages}
                  onChangeLanguageFilter={setLanguageFilter}
                  sort={sort}
                  direction={direction}
                  onChangeSort={(value) => {
                    setSort(value);
                    setRepoPage(1);
                  }}
                  onToggleDirection={() => {
                    setDirection((prev) => (prev === "asc" ? "desc" : "asc"));
                    setRepoPage(1);
                  }}
                  hasActiveFilters={hasRepoFilters}
                  onReset={handleResetRepoFilters}
                />

                {reposData && reposData.repositories.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <GitBranch
                      className="mb-2 h-6 w-6 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-medium text-foreground">No repositories found</p>
                    <p className="mt-1 text-xs text-secondary-foreground">
                      Adjust your owner or filter settings and try again.
                    </p>
                  </div>
                ) : visibleRepositories.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <p className="text-sm font-medium text-foreground">
                      No matching repositories on this page
                    </p>
                    <button
                      type="button"
                      onClick={() => setLanguageFilter("")}
                      className="mt-2 text-xs font-medium text-primary hover:text-primary-hover"
                    >
                      Clear language filter
                    </button>
                  </div>
                ) : (
                  <RepositoryTable
                    repositories={visibleRepositories}
                    selectedFullName={selectedRepo?.fullName ?? null}
                    page={repoPage}
                    hasMore={reposData?.pagination.hasMore ?? false}
                    onSelect={handleSelectRepo}
                    onChangePage={setRepoPage}
                  />
                )}
              </>
            )}
          </section>

          {/* Workflow Runs section (shown when a repository is selected) */}
          {selectedRepo && (
            <section
              aria-label={`GitHub Actions workflows for ${selectedRepo.fullName}`}
              className="rounded-card border border-border bg-surface p-5 shadow-card"
            >
              <div className="mb-4 flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <PlayCircle className="h-4 w-4 text-primary" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-foreground">
                      Workflow Runs ·{" "}
                      <span className="font-mono">{selectedRepo.fullName}</span>
                    </h2>
                    {repoDetails?.archived && (
                      <span className="rounded-[5px] border border-warning/25 bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium text-warning">
                        Archived
                      </span>
                    )}
                  </div>
                  {repoDetails && (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-secondary-foreground">
                      <span className="tabular inline-flex items-center gap-1">
                        <Star className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                        {repoDetails.stars.toLocaleString()}
                      </span>
                      <span className="tabular inline-flex items-center gap-1">
                        <GitFork className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                        {repoDetails.forks.toLocaleString()}
                      </span>
                      <span className="tabular">
                        {repoDetails.openIssues.toLocaleString()} open issues
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter workflow runs by status"
                    value={workflowStatusFilter}
                    onChange={(event) => {
                      setWorkflowStatusFilter(
                        event.target.value as WorkflowStatusFilter | "",
                      );
                      setRunsPage(1);
                    }}
                    className="h-8 rounded-control border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                  >
                    <option value="">All statuses</option>
                    <option value="completed">Completed</option>
                    <option value="success">Success</option>
                    <option value="failure">Failure</option>
                    <option value="in_progress">In progress</option>
                    <option value="queued">Queued</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="skipped">Skipped</option>
                    <option value="timed_out">Timed out</option>
                  </select>

                  <input
                    type="text"
                    aria-label="Filter workflow runs by branch"
                    value={branchInput}
                    onChange={(event) => {
                      setBranchInput(event.target.value);
                      setRunsPage(1);
                    }}
                    maxLength={255}
                    placeholder="Branch filter…"
                    className="h-8 w-40 rounded-control border border-border bg-surface px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                  />

                  {hasWorkflowFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setWorkflowStatusFilter("");
                        setBranchInput("");
                        setRunsPage(1);
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-secondary-foreground hover:bg-background hover:text-foreground"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {runsQuery.isPending ? (
                <div className="h-48 animate-pulse rounded-control border border-border bg-background" />
              ) : runsQuery.isError ? (
                <div className="flex items-start gap-2 rounded-control border border-danger/25 bg-danger/5 px-3.5 py-3 text-xs text-danger">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {runsQuery.error instanceof Error
                      ? runsQuery.error.message
                      : "Failed to load workflow runs."}
                  </span>
                </div>
              ) : runsData && runsData.runs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <PlayCircle
                    className="mb-2 h-6 w-6 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-foreground">No workflow runs found</p>
                  <p className="mt-1 text-xs text-secondary-foreground">
                    {hasWorkflowFilters
                      ? "Try clearing your status or branch filters."
                      : "This repository has no recorded GitHub Actions workflow runs."}
                  </p>
                </div>
              ) : runsData ? (
                <WorkflowRunsTable
                  runs={runsData.runs}
                  selectedRunId={selectedRun?.id ?? null}
                  page={runsPage}
                  totalCount={runsData.totalCount}
                  hasMore={runsData.pagination.hasMore}
                  onSelect={setSelectedRun}
                  onChangePage={setRunsPage}
                />
              ) : null}
            </section>
          )}
        </>
      )}

      <WorkflowRunDetails
        owner={selectedRepo?.owner ?? null}
        repo={selectedRepo?.name ?? null}
        run={selectedRun}
        onClose={() => setSelectedRun(null)}
      />
    </div>
  );
}
