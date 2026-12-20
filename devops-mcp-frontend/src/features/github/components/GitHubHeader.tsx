import { RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  REFRESH_INTERVAL_OPTIONS,
  type RefreshIntervalOption,
} from "@/features/system/types/system.types";
import { cn } from "@/lib/utils";
import { formatTime } from "../utils/github.utils";

export interface GitHubHeaderProps {
  lastUpdatedIso: string | null;
  isFetching: boolean;
  refreshInterval: RefreshIntervalOption;
  onChangeRefreshInterval: (value: RefreshIntervalOption) => void;
  onRefresh: () => void;
}

export function GitHubHeader({
  lastUpdatedIso,
  isFetching,
  refreshInterval,
  onChangeRefreshInterval,
  onRefresh,
}: GitHubHeaderProps) {
  return (
    <PageHeader
      title="GitHub & CI/CD"
      description="Monitor repositories, GitHub Actions workflows, and CI/CD execution activity."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="tabular text-xs text-secondary-foreground">
            {lastUpdatedIso ? `Updated ${formatTime(lastUpdatedIso)}` : "Not yet updated"}
          </span>

          <div
            role="group"
            aria-label="Auto-refresh interval"
            title="Default is 60s to conserve GitHub API quota"
            className="inline-flex h-8 items-center rounded-control border border-border bg-surface p-0.5"
          >
            {REFRESH_INTERVAL_OPTIONS.map((option) => {
              const active = refreshInterval === option.value;
              return (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => onChangeRefreshInterval(option.value)}
                  aria-pressed={active}
                  className={cn(
                    "h-full rounded-[6px] px-2 text-xs font-medium transition-colors",
                    active
                      ? "bg-primary-subtle text-primary"
                      : "text-secondary-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isFetching}
            className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-background disabled:opacity-60"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isFetching && "animate-spin")}
              aria-hidden="true"
            />
            {isFetching ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      }
    />
  );
}
