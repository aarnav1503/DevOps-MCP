import { cn } from "@/lib/utils";
import {
  LOG_SEVERITIES,
  type LogSeverity,
  type LogSummaryResult,
} from "../types/logs.types";
import { SEVERITY_META } from "../utils/logs-format";

export interface LogSummaryProps {
  summary: LogSummaryResult | null;
  isLoading: boolean;
  isError: boolean;
  activeSeverity: LogSeverity | "all";
  hasTextFilter: boolean;
  onSelectSeverity: (severity: LogSeverity | "all") => void;
}

export function LogSummary({
  summary,
  isLoading,
  isError,
  activeSeverity,
  hasTextFilter,
  onSelectSeverity,
}: LogSummaryProps) {
  return (
    <section aria-label="Log severity summary" className="space-y-2">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {LOG_SEVERITIES.map((severity) => {
          const meta = SEVERITY_META[severity];
          const isActive = activeSeverity === severity;
          const count = summary ? summary.countsBySeverity[severity] : null;

          return (
            <button
              key={severity}
              type="button"
              onClick={() => onSelectSeverity(isActive ? "all" : severity)}
              aria-pressed={isActive}
              disabled={!summary && !isLoading}
              className={cn(
                "flex flex-col items-start rounded-card border bg-surface p-4 text-left shadow-card transition-colors",
                isActive
                  ? meta.cardActiveClass
                  : "border-border hover:border-foreground/20 hover:bg-background/50",
                !summary && !isLoading && "cursor-default opacity-75",
              )}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-secondary-foreground">
                  <span className={cn("h-2 w-2 rounded-full", meta.dotClass)} aria-hidden="true" />
                  {meta.label}
                </span>
                {isActive && (
                  <span className="text-[10px] font-medium uppercase tracking-wider text-primary">
                    Filtered
                  </span>
                )}
              </div>

              {isLoading && count === null ? (
                <div className="mt-2 h-7 w-12 animate-pulse rounded bg-background" />
              ) : (
                <span
                  className={cn(
                    "tabular mt-2 text-2xl font-semibold tracking-tight",
                    count !== null && count > 0 ? meta.countClass : "text-foreground",
                  )}
                >
                  {count !== null ? count.toLocaleString() : "—"}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[11px] text-muted-foreground">
        <span>
          {isError
            ? "Severity summary unavailable — log search results remain usable."
            : summary
              ? `${summary.totalEntries.toLocaleString()} total ${
                  summary.totalEntries === 1 ? "entry" : "entries"
                } across ${summary.sourcesQueried.length} queried ${
                  summary.sourcesQueried.length === 1 ? "source" : "sources"
                } in the selected source & time window.`
              : "Loading severity summary…"}
        </span>
        {hasTextFilter && summary && (
          <span className="text-warning">
            Summary counts reflect the full source & time window (not narrowed by text search).
          </span>
        )}
      </div>
    </section>
  );
}
