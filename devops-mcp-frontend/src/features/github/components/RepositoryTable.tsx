import { ChevronLeft, ChevronRight, ExternalLink, Lock, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RepositorySummary } from "../types/github.types";
import { formatDateTime, isSafeExternalUrl } from "../utils/github.utils";

export interface RepositoryTableProps {
  repositories: RepositorySummary[];
  selectedFullName: string | null;
  page: number;
  hasMore: boolean;
  onSelect: (repo: RepositorySummary) => void;
  onChangePage: (nextPage: number) => void;
}

export function RepositoryTable({
  repositories,
  selectedFullName,
  page,
  hasMore,
  onSelect,
  onChangePage,
}: RepositoryTableProps) {
  return (
    <div className="space-y-3">
      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[740px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <th className="py-2.5 pr-3 font-medium">Repository</th>
              <th className="py-2.5 pr-3 font-medium">Owner</th>
              <th className="py-2.5 pr-3 font-medium">Visibility</th>
              <th className="py-2.5 pr-3 font-medium">Default branch</th>
              <th className="py-2.5 pr-3 font-medium">Language</th>
              <th className="py-2.5 pr-3 font-medium">Last updated</th>
              <th className="py-2.5 text-right font-medium">Link</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {repositories.map((repo) => {
              const isSelected = selectedFullName === repo.fullName;
              const safeUrl = isSafeExternalUrl(repo.url);

              return (
                <tr
                  key={repo.fullName}
                  onClick={() => onSelect(repo)}
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(repo);
                    }
                  }}
                  aria-selected={isSelected}
                  className={cn(
                    "cursor-pointer transition-colors focus:outline-none focus-visible:bg-primary-subtle",
                    isSelected ? "bg-primary-subtle" : "hover:bg-background/70",
                  )}
                >
                  <td className="py-3 pr-3">
                    <div className="font-medium text-foreground">{repo.name}</div>
                    {repo.description && (
                      <div className="max-w-[260px] truncate text-[11px] text-muted-foreground">
                        {repo.description}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3 font-mono text-[11px] text-secondary-foreground">
                    {repo.owner}
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3">
                    <span className="inline-flex items-center gap-1 rounded-[6px] border border-border bg-background px-2 py-0.5 text-[11px] font-medium capitalize text-secondary-foreground">
                      {repo.private ? (
                        <Lock className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                      ) : (
                        <Globe className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                      )}
                      {repo.visibility}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3 font-mono text-[11px] text-foreground">
                    {repo.defaultBranch}
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3 text-secondary-foreground">
                    {repo.language ?? "—"}
                  </td>
                  <td className="tabular whitespace-nowrap py-3 pr-3 text-secondary-foreground">
                    {repo.updatedAt ? formatDateTime(repo.updatedAt) : "—"}
                  </td>
                  <td className="py-3 text-right">
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(event) => event.stopPropagation()}
                        aria-label={`Open ${repo.fullName} on GitHub`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
                      >
                        GitHub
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
        {repositories.map((repo) => {
          const isSelected = selectedFullName === repo.fullName;
          const safeUrl = isSafeExternalUrl(repo.url);

          return (
            <button
              key={repo.fullName}
              type="button"
              onClick={() => onSelect(repo)}
              className={cn(
                "flex w-full flex-col gap-1.5 py-3 text-left transition-colors",
                isSelected && "-mx-2 rounded-control bg-primary-subtle px-2",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-foreground">{repo.fullName}</span>
                <span className="rounded-[6px] border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium capitalize text-secondary-foreground">
                  {repo.visibility}
                </span>
              </div>
              {repo.description && (
                <p className="line-clamp-2 text-xs text-secondary-foreground">
                  {repo.description}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="font-mono">
                  {repo.defaultBranch} · {repo.language ?? "—"}
                </span>
                <div className="flex items-center gap-2">
                  <span className="tabular">
                    {repo.updatedAt ? formatDateTime(repo.updatedAt) : "—"}
                  </span>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => event.stopPropagation()}
                      className="text-primary hover:underline"
                    >
                      Open
                    </a>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-secondary-foreground">
        <span className="tabular">Page {page}</span>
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
