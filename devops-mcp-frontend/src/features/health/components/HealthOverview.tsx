import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  ServiceEnabledFilter,
  ServiceHealthState,
  ServiceHealthSummary,
  ServiceStatusFilter,
} from "../types/health.types";
import { HEALTH_STATE_META } from "../utils/health-format";
import { HealthSummaryCard } from "./HealthSummaryCard";

export interface HealthOverviewProps {
  summary: ServiceHealthSummary | null;
  statusFilter: ServiceStatusFilter;
  enabledFilter: ServiceEnabledFilter;
  onSelectTotal: () => void;
  onSelectState: (state: ServiceHealthState) => void;
  onSelectDisabled: () => void;
}

const STATE_ICONS: Record<ServiceHealthState, typeof CheckCircle2> = {
  healthy: CheckCircle2,
  degraded: AlertTriangle,
  unhealthy: XCircle,
  unknown: HelpCircle,
};

export function HealthOverview({
  summary,
  statusFilter,
  enabledFilter,
  onSelectTotal,
  onSelectState,
  onSelectDisabled,
}: HealthOverviewProps) {
  const overallState: ServiceHealthState = summary?.overallState ?? "unknown";
  const meta = HEALTH_STATE_META[overallState];
  const Icon = STATE_ICONS[overallState];

  return (
    <div className="space-y-4">
      {/* Overall state banner */}
      <section
        aria-label="Overall service health state"
        className={cn(
          "rounded-card border bg-surface p-5 shadow-card",
          meta.borderClass,
        )}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={cn(
                "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-control border bg-background",
                meta.borderClass,
              )}
            >
              <Icon className={cn("h-4 w-4", meta.iconClass)} aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">
                  Overall Service Health
                </h2>
                <span
                  className={cn(
                    "inline-flex items-center rounded-[6px] border px-2 py-0.5 text-xs font-medium",
                    meta.badgeClass,
                  )}
                >
                  {meta.label}
                </span>
              </div>
              <p className="mt-1 text-xs text-secondary-foreground">
                {summary
                  ? summary.total === 0
                    ? "No monitored HTTP/HTTPS services are currently configured in the backend."
                    : meta.description
                  : "Loading service health summary…"}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground">
            Polling reads cached state · Use &ldquo;Run checks&rdquo; to probe actively
          </p>
        </div>
      </section>

      {/* Summary metric cards */}
      <section
        aria-label="Service health counts"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
      >
        <HealthSummaryCard
          label="Total"
          count={summary ? summary.total : null}
          active={statusFilter === "all" && enabledFilter === "all"}
          disabled={!summary}
          onClick={onSelectTotal}
        />
        <HealthSummaryCard
          label="Healthy"
          count={summary ? summary.healthy : null}
          active={statusFilter === "healthy" && enabledFilter !== "disabled"}
          dotClass={HEALTH_STATE_META.healthy.dotClass}
          countClass={summary && summary.healthy > 0 ? "text-success" : "text-foreground"}
          activeClass={HEALTH_STATE_META.healthy.cardActiveClass}
          disabled={!summary}
          onClick={() => onSelectState("healthy")}
        />
        <HealthSummaryCard
          label="Degraded"
          count={summary ? summary.degraded : null}
          active={statusFilter === "degraded" && enabledFilter !== "disabled"}
          dotClass={HEALTH_STATE_META.degraded.dotClass}
          countClass={summary && summary.degraded > 0 ? "text-warning" : "text-foreground"}
          activeClass={HEALTH_STATE_META.degraded.cardActiveClass}
          disabled={!summary}
          onClick={() => onSelectState("degraded")}
        />
        <HealthSummaryCard
          label="Unhealthy"
          count={summary ? summary.unhealthy : null}
          active={statusFilter === "unhealthy" && enabledFilter !== "disabled"}
          dotClass={HEALTH_STATE_META.unhealthy.dotClass}
          countClass={summary && summary.unhealthy > 0 ? "text-danger" : "text-foreground"}
          activeClass={HEALTH_STATE_META.unhealthy.cardActiveClass}
          disabled={!summary}
          onClick={() => onSelectState("unhealthy")}
        />
        <HealthSummaryCard
          label="Unknown"
          count={summary ? summary.unknown : null}
          active={statusFilter === "unknown" && enabledFilter !== "disabled"}
          dotClass={HEALTH_STATE_META.unknown.dotClass}
          activeClass={HEALTH_STATE_META.unknown.cardActiveClass}
          disabled={!summary}
          onClick={() => onSelectState("unknown")}
        />
        <HealthSummaryCard
          label="Disabled"
          count={summary ? summary.disabled : null}
          active={enabledFilter === "disabled"}
          countClass="text-secondary-foreground"
          disabled={!summary}
          onClick={onSelectDisabled}
        />
      </section>
    </div>
  );
}
