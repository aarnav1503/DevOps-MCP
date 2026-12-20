import { ArrowRight, ScrollText } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import type { DashboardLogsSection, LogSeverity } from "../types/dashboard.types";
import { formatTime } from "../utils/format";

export interface RecentActivityProps {
  logs: DashboardLogsSection | null;
  errorMessage?: string;
}

const SEVERITY_BADGE: Record<LogSeverity, string> = {
  FATAL: "border-danger/30 bg-danger/10 text-danger",
  ERROR: "border-danger/25 bg-danger/10 text-danger",
  WARN: "border-warning/25 bg-warning/10 text-warning",
  INFO: "border-primary/20 bg-primary-subtle text-primary",
  DEBUG: "border-border bg-background text-secondary-foreground",
};

export function RecentActivity({ logs, errorMessage }: RecentActivityProps) {
  const counts = logs?.summary.countsBySeverity ?? null;
  const entries = logs?.recentErrors.errors ?? [];

  return (
    <article className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex items-center gap-2">
          <ScrollText className="h-4 w-4 text-secondary-foreground" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-foreground">Recent Logs & Errors</h3>
        </div>
        <Link
          to="/logs"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
        >
          View all logs
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {logs === null ? (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <ScrollText className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">Logs unavailable</p>
          <p className="mt-1 max-w-xs text-xs text-secondary-foreground">
            {errorMessage ?? "Log summary could not be loaded."}
          </p>
        </div>
      ) : (
        <div className="mt-4 flex flex-1 flex-col">
          {counts && (
            <div className="mb-3 flex flex-wrap gap-2 text-[11px]">
              {(["FATAL", "ERROR", "WARN", "INFO", "DEBUG"] as const).map((sev) => (
                <span
                  key={sev}
                  className={cn(
                    "tabular inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 font-medium",
                    SEVERITY_BADGE[sev],
                  )}
                >
                  {sev}: {counts[sev]}
                </span>
              ))}
            </div>
          )}

          {entries.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
              <p className="text-sm font-medium text-foreground">No recent errors</p>
              <p className="mt-1 max-w-xs text-xs text-secondary-foreground">
                {logs.summary.totalEntries === 0
                  ? "No log entries were collected from configured sources."
                  : `Analyzed ${logs.summary.totalEntries} log entries with no ERROR or FATAL events.`}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {entries.slice(0, 5).map((entry, idx) => (
                <li
                  key={`${entry.fingerprint}-${idx}`}
                  className="py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center rounded-[5px] border px-1.5 py-0.5 text-[10px] font-semibold",
                          SEVERITY_BADGE[entry.severity],
                        )}
                      >
                        {entry.severity}
                      </span>
                      <span className="truncate font-medium text-secondary-foreground">
                        {entry.source}
                      </span>
                    </div>
                    <span className="tabular text-[11px] text-muted-foreground">
                      {formatTime(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-foreground">{entry.message}</p>
                </li>
              ))}
            </ul>
          )}

          {logs.recentErrors.sourceWarnings.length > 0 && (
            <p className="mt-3 text-[11px] text-muted-foreground">
              Note: {logs.recentErrors.sourceWarnings[0]}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
