import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { DashboardOverview } from "../types/dashboard.types";
import { formatUptime } from "../utils/format";

export interface InfrastructureStatusProps {
  overview: DashboardOverview;
}

type DisplayStatus = "healthy" | "degraded" | "critical" | "unknown";

function mapStatus(status: DashboardOverview["overallStatus"] | undefined): DisplayStatus {
  if (status === "healthy") return "healthy";
  if (status === "degraded") return "degraded";
  if (status === "unhealthy") return "critical";
  return "unknown";
}

const STATUS_META: Record<
  DisplayStatus,
  {
    label: string;
    description: string;
    icon: typeof CheckCircle2;
    badgeClass: string;
    iconClass: string;
    borderClass: string;
  }
> = {
  healthy: {
    label: "Healthy",
    description: "All available monitored modules are responding normally.",
    icon: CheckCircle2,
    badgeClass: "bg-success/10 text-success border-success/20",
    iconClass: "text-success",
    borderClass: "border-border",
  },
  degraded: {
    label: "Degraded",
    description: "One or more modules reported partial data, degraded latency, or warnings.",
    icon: AlertTriangle,
    badgeClass: "bg-warning/10 text-warning border-warning/25",
    iconClass: "text-warning",
    borderClass: "border-warning/30",
  },
  critical: {
    label: "Critical",
    description: "At least one monitored service is currently unhealthy.",
    icon: XCircle,
    badgeClass: "bg-danger/10 text-danger border-danger/25",
    iconClass: "text-danger",
    borderClass: "border-danger/30",
  },
  unknown: {
    label: "Unknown",
    description: "Overall infrastructure status could not be determined.",
    icon: HelpCircle,
    badgeClass: "bg-background text-secondary-foreground border-border",
    iconClass: "text-muted-foreground",
    borderClass: "border-border",
  },
};

export function InfrastructureStatus({ overview }: InfrastructureStatusProps) {
  const display = mapStatus(overview.overallStatus);
  const meta = STATUS_META[display];
  const Icon = meta.icon;

  const systemInfo = overview.system?.system ?? null;
  const hostLine = [
    systemInfo?.hostname,
    systemInfo?.os.distro ?? systemInfo?.platform,
    systemInfo?.architecture,
  ]
    .filter((part): part is string => Boolean(part))
    .join(" · ");

  const errorEntries = Object.entries(overview.errors);
  const healthSummary = overview.health?.summary ?? null;
  const dockerCounts = overview.docker?.counts ?? null;
  const stoppedContainers =
    dockerCounts !== null ? Math.max(0, dockerCounts.total - dockerCounts.running) : null;

  return (
    <section
      aria-label="Infrastructure status summary"
      className={cn(
        "rounded-card border bg-surface p-5 shadow-card",
        meta.borderClass,
      )}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3.5">
          <div
            className={cn(
              "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-control border bg-background",
              meta.borderClass,
            )}
          >
            <Icon className={cn("h-5 w-5", meta.iconClass)} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">
                Infrastructure Status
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
            <p className="mt-1 text-sm text-secondary-foreground">{meta.description}</p>
            {hostLine && (
              <p className="mt-1 text-xs text-muted-foreground">{hostLine}</p>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-8 gap-y-3 border-t border-border pt-4 sm:grid-cols-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Uptime</dt>
            <dd className="tabular mt-0.5 text-sm font-semibold text-foreground">
              {formatUptime(systemInfo?.uptimeSeconds)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Healthy Services</dt>
            <dd className="tabular mt-0.5 text-sm font-semibold text-foreground">
              {healthSummary ? healthSummary.healthy : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Unhealthy Services</dt>
            <dd
              className={cn(
                "tabular mt-0.5 text-sm font-semibold",
                healthSummary && healthSummary.unhealthy > 0
                  ? "text-danger"
                  : "text-foreground",
              )}
            >
              {healthSummary ? healthSummary.unhealthy : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Containers</dt>
            <dd className="tabular mt-0.5 text-sm font-semibold text-foreground">
              {dockerCounts
                ? `${dockerCounts.running} up / ${stoppedContainers} stopped`
                : "—"}
            </dd>
          </div>
        </dl>
      </div>

      {errorEntries.length > 0 && (
        <div
          role="status"
          className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control border border-warning/25 bg-warning/5 px-3 py-2 text-xs text-foreground"
        >
          <span className="font-medium text-warning">Partial data:</span>
          {errorEntries.map(([section, message]) => (
            <span key={section} className="text-secondary-foreground">
              <strong className="font-medium capitalize text-foreground">{section}:</strong>{" "}
              {message}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
