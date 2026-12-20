import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WorkflowRunSummary } from "../types/github.types";
import {
  formatDateTime,
  getWorkflowBadgeMeta,
  isSafeExternalUrl,
} from "../utils/github.utils";

export interface WorkflowRunsTableProps {
  runs: WorkflowRunSummary[];
  selectedRunId: number | null;
  page: number;
  totalCount: number;
  hasMore: boolean;
  onSelect: (run: WorkflowRunSummary) => void;
  onChangePage: (nextPage: number) => void;
}

export function WorkflowRunsTable({
  runs,
  selectedRunId,
  page,
  totalCount,
  hasMore,
  onSelect,
  onChangePage,
}: WorkflowRunsTableProps) {
  return (
    <div className="space-y-3">
      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <th className="py-2.5 pr-3 font-medium">Workflow</th>
              <th className="py-2.5 pr-3 font-medium">Branch</th>
              <th className="py-2.5 pr-3 font-medium">Status</th>
              <th className="py-2.5 pr-3 font-medium">Commit</th>
              <th className="py-2.5 pr-3 font-medium">Event</th>
              <th className="py-2.5 pr-3 font-medium">Updated</th>
              <th className="py-2.5 text-right font-medium">Link</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {runs.map((run) => {
              const badge = getWorkflowBadgeMeta(run.status, run.conclusion);
              const isSelected = selectedRunId === run.id;
              const safeUrl = isSafeExternalUrl(run.url);

              return (
                <tr
                  key={run.id}
                  onClick={() => onSelect(run)}
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(run);
                    }
                  }}
                  aria-selected={isSelected}
                  className={cn(
                    "cursor-pointer transition-colors focus:outline-none focus-visible:bg-primary-subtle",
                    isSelected ? "bg-primary-subtle" : "hover:bg-background/70",
                  )}
                >
                  <td className="py-3 pr-3">
                    <div className="font-medium text-foreground">{run.name}</div>
                    <div className="tabular text-[11px] text-muted-foreground">
                      {run.runNumber !== null ? `#${run.runNumber}` : `Run ${run.id}`}
                      {run.attempt !== null && run.attempt > 1 ? ` · attempt ${run.attempt}` : ""}
                    </div>
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3 font-mono text-[11px] text-foreground">
                    {run.headBranch ?? "—"}
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium capitalize",
                        badge.badgeClass,
                      )}
                      title={`Status: ${run.status ?? "unknown"} · Conclusion: ${run.conclusion ?? "none"}`}
                    >
                      <span
                        className={cn("h-1.5 w-1.5 rounded-full", badge.dotClass)}
                        aria-hidden="true"
                      />
                      {badge.label}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3 font-mono text-[11px] text-secondary-foreground">
                    {run.headSha ? run.headSha.slice(0, 7) : "—"}
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3 text-secondary-foreground">
                    {run.event ?? "—"}
                  </td>
                  <td className="tabular whitespace-nowrap py-3 pr-3 text-secondary-foreground">
                    {run.updatedAt ? formatDateTime(run.updatedAt) : run.createdAt ? formatDateTime(run.createdAt) : "—"}
                  </td>
                  <td className="py-3 text-right">
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(event) => event.stopPropagation()}
                        aria-label={`Open workflow run ${run.runNumber ?? run.id} on GitHub`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
                      >
                        Actions
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked cards */}
      <div className="divide-y divide-border md:hidden">
        {runs.map((run) => {
          const badge = getWorkflowBadgeMeta(run.status, run.conclusion);
          const isSelected = selectedRunId === run.id;

          return (
            <button
              key={run.id}
              type="button"
              onClick={() => onSelect(run)}
              className={cn(
                "flex w-full flex-col gap-1.5 py-3 text-left transition-colors",
                isSelected && "-mx-2 rounded-control bg-primary-subtle px-2",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-foreground">
                  {run.name}{" "}
                  <span className="tabular text-xs font-normal text-muted-foreground">
                    {run.runNumber !== null ? `#${run.runNumber}` : ""}
                  </span>
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-[6px] border px-1.5 py-0.5 text-[10px] font-medium capitalize",
                    badge.badgeClass,
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", badge.dotClass)} aria-hidden="true" />
                  {badge.label}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="font-mono">
                  {run.headBranch ?? "—"} · {run.headSha ? run.headSha.slice(0, 7) : "—"}
                </span>
                <span className="tabular">
                  {run.updatedAt ? formatDateTime(run.updatedAt) : "—"}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-secondary-foreground">
        <span className="tabular">
          Page {page} · {totalCount.toLocaleString()} total runs reported
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangePage(Math.max(1, page - 1))}
            disabled={page <= 1}
            className="inline-flex h-8 items-center gap-1 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-foreground hover:bg-background disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </button>
          <button
            type="button"
            onClick={() => onChangePage(page + 1)}
            disabled={!hasMore}
            className="inline-flex h-8 items-center gap-1 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-foreground hover:bg-background disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
