import { RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { cn } from "@/lib/utils";
import { formatTime } from "../utils/format";

export interface DashboardHeaderProps {
  lastUpdatedIso: string | null;
  isFetching: boolean;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  onRefresh: () => void;
}

export function DashboardHeader({
  lastUpdatedIso,
  isFetching,
  autoRefresh,
  onToggleAutoRefresh,
  onRefresh,
}: DashboardHeaderProps) {
  return (
    <PageHeader
      title="Overview"
      description="Monitor your infrastructure, services and deployment activity from one place."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="tabular text-xs text-secondary-foreground">
            {lastUpdatedIso ? `Updated ${formatTime(lastUpdatedIso)}` : "Not yet updated"}
          </span>

          <button
            type="button"
            onClick={onToggleAutoRefresh}
            aria-pressed={autoRefresh}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-control border px-2.5 text-xs font-medium transition-colors",
              autoRefresh
                ? "border-primary/25 bg-primary-subtle text-primary"
                : "border-border bg-surface text-secondary-foreground hover:bg-background hover:text-foreground",
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                autoRefresh ? "bg-primary" : "bg-muted-foreground",
              )}
              aria-hidden="true"
            />
            {autoRefresh ? "Auto-refresh 30s" : "Auto-refresh off"}
          </button>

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
