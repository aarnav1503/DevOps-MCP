import { RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  REFRESH_INTERVAL_OPTIONS,
  type RefreshIntervalOption,
} from "@/features/system/types/system.types";
import { cn } from "@/lib/utils";
import { formatTime } from "../utils/security.utils";

export interface SecurityHeaderProps {
  lastUpdatedIso: string | null;
  isFetching: boolean;
  refreshInterval: RefreshIntervalOption;
  onChangeRefreshInterval: (value: RefreshIntervalOption) => void;
  onRefresh: () => void;
}

export function SecurityHeader({
  lastUpdatedIso,
  isFetching,
  refreshInterval,
  onChangeRefreshInterval,
  onRefresh,
}: SecurityHeaderProps) {
  return (
    <PageHeader
      title="Security & Audit"
      description="Monitor access controls, security events, and operational activity across DevOps MCP."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="tabular text-xs text-secondary-foreground">
            {lastUpdatedIso ? `Updated ${formatTime(lastUpdatedIso)}` : "Not yet updated"}
          </span>

          <div
            role="group"
            aria-label="Auto-refresh interval"
            title="Default is Off because audit reads are themselves recorded in the bounded audit log"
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
