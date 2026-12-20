import { ArrowRight, HeartPulse } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import type {
  DashboardHealthSection,
  ServiceHealthState,
} from "../types/dashboard.types";
import { formatTime } from "../utils/format";

export interface ServiceHealthSummaryProps {
  health: DashboardHealthSection | null;
  errorMessage?: string;
}

const SERVICE_STATE_META: Record<
  ServiceHealthState,
  { label: string; className: string }
> = {
  healthy: {
    label: "Healthy",
    className: "border-success/20 bg-success/10 text-success",
  },
  degraded: {
    label: "Degraded",
    className: "border-warning/25 bg-warning/10 text-warning",
  },
  unhealthy: {
    label: "Unhealthy",
    className: "border-danger/25 bg-danger/10 text-danger",
  },
  unknown: {
    label: "Unknown",
    className: "border-border bg-background text-secondary-foreground",
  },
};

export function ServiceHealthSummary({
  health,
  errorMessage,
}: ServiceHealthSummaryProps) {
  return (
    <article className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex items-center gap-2">
          <HeartPulse className="h-4 w-4 text-secondary-foreground" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-foreground">Service Health</h3>
        </div>
        <Link
          to="/health"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
        >
          View all services
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {health === null ? (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <HeartPulse className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">Health data unavailable</p>
          <p className="mt-1 max-w-xs text-xs text-secondary-foreground">
            {errorMessage ?? "Service health status could not be loaded."}
          </p>
        </div>
      ) : health.services.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <HeartPulse className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">No services configured</p>
          <p className="mt-1 max-w-xs text-xs text-secondary-foreground">
            Add monitored endpoints in <code className="text-[11px]">HEALTH_SERVICES_JSON</code> to
            track availability here.
          </p>
        </div>
      ) : (
        <div className="mt-4 flex-1">
          <ul className="divide-y divide-border">
            {health.services.slice(0, 6).map((svc) => {
              const badge = SERVICE_STATE_META[svc.latestState];
              return (
                <li
                  key={svc.name}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{svc.name}</p>
                    <p className="tabular truncate text-[11px] text-muted-foreground">
                      {svc.lastCheckedAt
                        ? `Checked ${formatTime(svc.lastCheckedAt)}`
                        : "Not checked yet"}
                      {svc.lastResponseTimeMs !== null
                        ? ` · ${svc.lastResponseTimeMs} ms`
                        : ""}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium",
                      badge.className,
                    )}
                  >
                    {svc.enabled ? badge.label : "Disabled"}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </article>
  );
}
