import { MemoryStick } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DEFAULT_RESOURCE_THRESHOLDS,
  type MemoryInfo,
} from "../types/system.types";
import {
  classifyResourceUsage,
  formatBytes,
  formatPercent,
} from "../utils/system-format";

export interface MemoryMonitoringProps {
  memory: MemoryInfo | null;
  errorMessage?: string;
}

export function MemoryMonitoring({ memory, errorMessage }: MemoryMonitoringProps) {
  const status = classifyResourceUsage(memory?.usagePercent);
  const clamped =
    memory?.usagePercent !== null &&
    memory?.usagePercent !== undefined &&
    Number.isFinite(memory.usagePercent)
      ? Math.min(100, Math.max(0, memory.usagePercent))
      : 0;

  const total = memory?.totalBytes ?? null;
  const used = memory?.usedBytes ?? null;
  const available = memory?.availableBytes ?? null;
  const availablePct =
    total !== null && total > 0 && available !== null
      ? Math.min(100, Math.max(0, (available / total) * 100))
      : null;

  return (
    <article className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-border bg-background text-secondary-foreground">
            <MemoryStick className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Memory Monitoring</h2>
            <p className="text-xs text-muted-foreground">System RAM allocation</p>
          </div>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium",
            status.badgeClass,
          )}
        >
          {status.label}
        </span>
      </div>

      {memory === null ? (
        <div className="mt-6 rounded-control border border-dashed border-border bg-background/60 px-4 py-8 text-center text-xs text-secondary-foreground">
          {errorMessage ?? "Memory metrics are currently unavailable."}
        </div>
      ) : (
        <div className="mt-5 flex flex-1 flex-col justify-between gap-5">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="tabular text-3xl font-semibold tracking-tight text-foreground">
                {formatPercent(memory.usagePercent)}
              </span>
              <span className="tabular text-xs text-muted-foreground">
                Warn {DEFAULT_RESOURCE_THRESHOLDS.warning}% · Crit{" "}
                {DEFAULT_RESOURCE_THRESHOLDS.critical}%
              </span>
            </div>

            {/* Proportional Used vs Available stacked bar */}
            <div
              className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-background"
              role="progressbar"
              aria-label="Memory utilization"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={
                memory.usagePercent !== null ? Math.round(clamped) : undefined
              }
            >
              <div
                className={cn("h-full transition-[width] duration-300", status.barClass)}
                style={{ width: `${clamped}%` }}
                title={`Used: ${formatBytes(used)}`}
              />
              {availablePct !== null && (
                <div
                  className="h-full bg-primary/20 transition-[width] duration-300"
                  style={{ width: `${Math.min(100 - clamped, availablePct)}%` }}
                  title={`Available: ${formatBytes(available)}`}
                />
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-secondary-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className={cn("h-2 w-2 rounded-full", status.barClass)} aria-hidden="true" />
                Used ({formatBytes(used)})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-primary/25" aria-hidden="true" />
                Available ({formatBytes(available)})
              </span>
            </div>
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <dl className="grid grid-cols-3 gap-3">
              <div>
                <dt className="text-[11px] font-medium text-muted-foreground">Total RAM</dt>
                <dd className="tabular mt-0.5 text-xs font-semibold text-foreground">
                  {formatBytes(total)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-muted-foreground">Used RAM</dt>
                <dd className="tabular mt-0.5 text-xs font-semibold text-foreground">
                  {formatBytes(used)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-muted-foreground">Available RAM</dt>
                <dd className="tabular mt-0.5 text-xs font-semibold text-foreground">
                  {formatBytes(available)}
                </dd>
              </div>
            </dl>
            <p className="text-[11px] text-muted-foreground">
              Swap and separate raw free-memory fields are not exposed by the current backend API.
            </p>
          </div>
        </div>
      )}
    </article>
  );
}
