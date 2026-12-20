import { Cpu } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DEFAULT_RESOURCE_THRESHOLDS,
  type CpuInfo,
} from "../types/system.types";
import {
  classifyResourceUsage,
  formatGhz,
  formatPercent,
  textOrDash,
} from "../utils/system-format";

export interface CpuMonitoringProps {
  cpu: CpuInfo | null;
  errorMessage?: string;
}

export function CpuMonitoring({ cpu, errorMessage }: CpuMonitoringProps) {
  const status = classifyResourceUsage(cpu?.usagePercent);
  const clamped =
    cpu?.usagePercent !== null && cpu?.usagePercent !== undefined && Number.isFinite(cpu.usagePercent)
      ? Math.min(100, Math.max(0, cpu.usagePercent))
      : 0;

  return (
    <article className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-border bg-background text-secondary-foreground">
            <Cpu className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">CPU Monitoring</h2>
            <p className="truncate text-xs text-muted-foreground">
              {[cpu?.manufacturer, cpu?.model].filter(Boolean).join(" ") || "Host processor"}
            </p>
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

      {cpu === null ? (
        <div className="mt-6 rounded-control border border-dashed border-border bg-background/60 px-4 py-8 text-center text-xs text-secondary-foreground">
          {errorMessage ?? "CPU metrics are currently unavailable."}
        </div>
      ) : (
        <div className="mt-5 flex flex-1 flex-col justify-between gap-5">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="tabular text-3xl font-semibold tracking-tight text-foreground">
                {formatPercent(cpu.usagePercent)}
              </span>
              <span className="tabular text-xs text-muted-foreground">
                Warn {DEFAULT_RESOURCE_THRESHOLDS.warning}% · Crit{" "}
                {DEFAULT_RESOURCE_THRESHOLDS.critical}%
              </span>
            </div>

            <div
              className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-background"
              role="progressbar"
              aria-label="CPU utilization"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={
                cpu.usagePercent !== null ? Math.round(clamped) : undefined
              }
            >
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-300",
                  status.barClass,
                )}
                style={{ width: `${clamped}%` }}
              />
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 border-t border-border pt-4 sm:grid-cols-3">
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">Manufacturer</dt>
              <dd className="mt-0.5 truncate text-xs font-semibold text-foreground">
                {textOrDash(cpu.manufacturer)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">Logical Cores</dt>
              <dd className="tabular mt-0.5 text-xs font-semibold text-foreground">
                {cpu.cores.logical !== null ? cpu.cores.logical : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">Physical Cores</dt>
              <dd className="tabular mt-0.5 text-xs font-semibold text-foreground">
                {cpu.cores.physical !== null ? cpu.cores.physical : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">Current Speed</dt>
              <dd className="tabular mt-0.5 text-xs font-semibold text-foreground">
                {formatGhz(cpu.speedGhz.current)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">Base Speed</dt>
              <dd className="tabular mt-0.5 text-xs font-semibold text-foreground">
                {formatGhz(cpu.speedGhz.base)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">Max Speed</dt>
              <dd className="tabular mt-0.5 text-xs font-semibold text-foreground">
                {formatGhz(cpu.speedGhz.max)}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </article>
  );
}
