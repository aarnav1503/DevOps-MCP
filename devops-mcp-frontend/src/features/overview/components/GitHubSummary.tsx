import { ArrowRight, ExternalLink, GitBranch } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import type { DashboardGitHubSection } from "../types/dashboard.types";
import { formatDateTime } from "../utils/format";

export interface GitHubSummaryProps {
  github: DashboardGitHubSection | null;
  errorMessage?: string;
}

function conclusionClass(conclusion: string | null, status: string | null): string {
  const val = (conclusion ?? status ?? "").toLowerCase();
  if (val === "success") return "border-success/20 bg-success/10 text-success";
  if (val === "failure" || val === "timed_out") {
    return "border-danger/25 bg-danger/10 text-danger";
  }
  if (val === "in_progress" || val === "queued" || val === "cancelled") {
    return "border-warning/25 bg-warning/10 text-warning";
  }
  return "border-border bg-background text-secondary-foreground";
}

export function GitHubSummary({ github, errorMessage }: GitHubSummaryProps) {
  const allRuns =
    github?.workflows.flatMap((group) =>
      group.runs.map((run) => ({ ...run, repository: group.repository })),
    ) ?? [];
  const succeeded = allRuns.filter((run) => run.conclusion === "success").length;
  const failed = allRuns.filter(
    (run) => run.conclusion === "failure" || run.conclusion === "timed_out",
  ).length;

  return (
    <article className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-secondary-foreground" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-foreground">GitHub & CI/CD</h3>
        </div>
        <Link
          to="/github"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
        >
          View GitHub activity
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {github === null ? (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <GitBranch className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">GitHub unavailable</p>
          <p className="mt-1 max-w-xs text-xs text-secondary-foreground">
            {errorMessage ??
              "Configure GITHUB_OWNER or GITHUB_TOKEN on the backend to inspect repositories and workflows."}
          </p>
        </div>
      ) : (
        <div className="mt-4 flex flex-1 flex-col">
          <dl className="grid grid-cols-4 gap-3">
            <div className="rounded-control border border-border bg-background/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium text-muted-foreground">Repos</dt>
              <dd className="tabular mt-0.5 text-lg font-semibold text-foreground">
                {github.repositories.length}
              </dd>
            </div>
            <div className="rounded-control border border-border bg-background/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium text-muted-foreground">Recent</dt>
              <dd className="tabular mt-0.5 text-lg font-semibold text-foreground">
                {allRuns.length}
              </dd>
            </div>
            <div className="rounded-control border border-border bg-background/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium text-muted-foreground">Passed</dt>
              <dd className="tabular mt-0.5 text-lg font-semibold text-success">
                {succeeded}
              </dd>
            </div>
            <div className="rounded-control border border-border bg-background/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium text-muted-foreground">Failed</dt>
              <dd
                className={cn(
                  "tabular mt-0.5 text-lg font-semibold",
                  failed > 0 ? "text-danger" : "text-foreground",
                )}
              >
                {failed}
              </dd>
            </div>
          </dl>

          {allRuns.length === 0 ? (
            <p className="mt-4 text-xs text-secondary-foreground">
              No recent workflow runs returned for sampled repositories.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {allRuns.slice(0, 5).map((run) => {
                const badgeText = run.conclusion ?? run.status ?? "unknown";
                return (
                  <li
                    key={`${run.repository}-${run.id}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <a
                        href={run.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex max-w-full items-center gap-1 truncate font-medium text-foreground hover:text-primary"
                      >
                        <span className="truncate">{run.name}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </a>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {run.repository}
                        {run.headBranch ? ` · ${run.headBranch}` : ""}
                        {run.updatedAt ? ` · ${formatDateTime(run.updatedAt)}` : ""}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium capitalize",
                        conclusionClass(run.conclusion, run.status),
                      )}
                    >
                      {badgeText.replace(/_/g, " ")}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}
