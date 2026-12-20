import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DEFAULT_RESOURCE_THRESHOLDS,
  type ResourceThresholdConfig,
} from "../types/dashboard.types";
import { formatPercent } from "../utils/format";

export interface MetricDetailRow {
  label: string;
  value: string;
}

export interface MetricCardProps {
  title: string;
  icon: LucideIcon;
  usagePercent: number | null;
  subtitle?: string;
  details: MetricDetailRow[];
  unavailableReason?: string | null;
  thresholds?: ResourceThresholdConfig;
}

export function MetricCard({
  title,
  icon: Icon,
  usagePercent,
  subtitle,
  details,
  unavailableReason,
  thresholds = DEFAULT_RESOURCE_THRESHOLDS,
}: MetricCardProps) {
  const hasPercent =
    usagePercent !== null && usagePercent !== undefined && Number.isFinite(usagePercent);
  const clamped = hasPercent ? Math.min(100, Math.max(0, usagePercent)) : 0;

  let toneLabel = "Unavailable";
  let barClass = "bg-muted-foreground/40";
  let badgeClass = "border-border bg-background text-secondary-foreground";

  if (hasPercent) {
    if (clamped >= thresholds.critical) {
      toneLabel = "Critical";
      barClass = "bg-danger";
      badgeClass = "border-danger/25 bg-danger/10 text-danger";
    } else if (clamped >= thresholds.warning) {
      toneLabel = "Warning";
      barClass = "bg-warning";
      badgeClass = "border-warning/25 bg-warning/10 text-warning";
    } else {
      toneLabel = "Normal";
      barClass = "bg-success";
      badgeClass = "border-success/20 bg-success/10 text-success";
    }
  }

  return (
    <article className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-control border border-border bg-background text-secondary-foreground">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            {subtitle && (
              <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
            )}
          </div>
        </div>

        <span
          className={cn(
            "inline-flex shrink-0 items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium",
            badgeClass,
          )}
        >
          {toneLabel}
        </span>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="tabular text-2xl font-semibold tracking-tight text-foreground">
            {formatPercent(usagePercent)}
          </span>
          {hasPercent && (
            <span className="text-[11px] text-muted-foreground">
              Warn {thresholds.warning}% · Crit {thresholds.critical}%
            </span>
          )}
        </div>

        <div
          className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-background"
          role="progressbar"
          aria-label={`${title} usage`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={hasPercent ? Math.round(clamped) : undefined}
        >
          <div
            className={cn("h-full rounded-full transition-[width] duration-300", barClass)}
            style={{ width: `${hasPercent ? clamped : 0}%` }}
          />
        </div>
      </div>

      {unavailableReason ? (
        <p className="mt-4 text-xs text-secondary-foreground">{unavailableReason}</p>
      ) : (
        <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3.5">
          {details.map((row) => (
            <div key={row.label} className="min-w-0">
              <dt className="truncate text-[11px] font-medium text-muted-foreground">
                {row.label}
              </dt>
              <dd className="tabular truncate text-xs font-semibold text-foreground">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </article>
  );
}
