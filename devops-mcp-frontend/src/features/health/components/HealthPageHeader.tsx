import { Play, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  REFRESH_INTERVAL_OPTIONS,
  type RefreshIntervalOption,
} from "@/features/system/types/system.types";
import { cn } from "@/lib/utils";
import { formatTime } from "../utils/health-format";

export interface HealthPageHeaderProps {
  lastUpdatedIso: string | null;
  isFetching: boolean;
  isRunningChecks: boolean;
  hasEnabledServices: boolean;
  refreshInterval: RefreshIntervalOption;
  onChangeRefreshInterval: (value: RefreshIntervalOption) => void;
  onRefresh: () => void;
  onRunAllChecks: () => void;
}

export function HealthPageHeader({
  lastUpdatedIso,
  isFetching,
  isRunningChecks,
  hasEnabledServices,
  refreshInterval,
  onChangeRefreshInterval,
  onRefresh,
  onRunAllChecks,
}: HealthPageHeaderProps) {
  return (
    <PageHeader
      title="Service Health"
      description="Monitor endpoint availability and service response performance."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="tabular text-xs text-secondary-foreground">
            {lastUpdatedIso ? `Updated ${formatTime(lastUpdatedIso)}` : "Not yet updated"}
          </span>

          <div
            role="group"
            aria-label="Auto-refresh interval"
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
            disabled={isFetching || isRunningChecks}
            title="Refresh cached health status without sending outbound probes"
            className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-background disabled:opacity-60"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isFetching && "animate-spin")}
              aria-hidden="true"
            />
            {isFetching ? "Refreshing…" : "Refresh"}
          </button>

          <button
            type="button"
            onClick={onRunAllChecks}
            disabled={!hasEnabledServices || isRunningChecks}
            title={
              hasEnabledServices
                ? "Actively probe all enabled services (updates failure counts)"
                : "No enabled services configured to check"
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-control bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play
              className={cn("h-3 w-3", isRunningChecks && "animate-pulse")}
              aria-hidden="true"
            />
            {isRunningChecks ? "Checking…" : "Run checks"}
          </button>
        </div>
      }
    />
  );
}
