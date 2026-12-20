import { AlertCircle } from "lucide-react";
import type { HealthFailureRecord } from "../types/health.types";
import {
  formatDateTime,
  formatFailureReason,
  formatLatencyMs,
} from "../utils/health-format";

export interface RecentFailuresPanelProps {
  failures: HealthFailureRecord[];
  onSelectServiceName: (name: string) => void;
}

export function RecentFailuresPanel({
  failures,
  onSelectServiceName,
}: RecentFailuresPanelProps) {
  if (failures.length === 0) return null;

  return (
    <section
      aria-label="Recent service health failures"
      className="rounded-card border border-danger/25 bg-surface shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <AlertCircle className="h-4 w-4 text-danger" aria-hidden="true" />
          Recent Failures
          <span className="tabular rounded-[6px] border border-danger/20 bg-danger/10 px-1.5 py-0.5 text-[11px] font-medium text-danger">
            {failures.length}
          </span>
        </h2>
        <span className="text-[11px] text-muted-foreground">
          Latest in-memory failures reported by the backend (up to 20)
        </span>
      </div>

      <div className="divide-y divide-border">
        {failures.slice(0, 8).map((failure, idx) => (
          <button
            key={`${failure.service}-${failure.checkedAt}-${idx}`}
            type="button"
            onClick={() => onSelectServiceName(failure.service)}
            className="flex w-full flex-col gap-1 px-5 py-3 text-left transition-colors hover:bg-background/70 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-foreground">{failure.service}</span>
                <span className="rounded-[5px] border border-danger/20 bg-danger/10 px-1.5 py-0.5 text-[10px] font-medium text-danger">
                  {formatFailureReason(failure.failureReason)}
                </span>
                {failure.statusCode !== null && (
                  <span className="tabular font-mono text-[11px] text-secondary-foreground">
                    HTTP {failure.statusCode}
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-secondary-foreground">{failure.message}</p>
            </div>
            <div className="shrink-0 text-[11px] text-muted-foreground sm:text-right">
              <div className="tabular">{formatDateTime(failure.checkedAt)}</div>
              <div className="tabular">
                {formatLatencyMs(failure.responseTimeMs)} · {failure.consecutiveFailures} consecutive
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
