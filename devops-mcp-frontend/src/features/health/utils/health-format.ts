import type {
  HealthFailureReason,
  ServiceHealthState,
} from "../types/health.types";

export { formatDateTime, formatTime } from "@/features/overview/utils/format";

export const HEALTH_STATE_META: Record<
  ServiceHealthState,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
    iconClass: string;
    borderClass: string;
    cardActiveClass: string;
    description: string;
  }
> = {
  healthy: {
    label: "Healthy",
    badgeClass: "border-success/25 bg-success/10 text-success",
    dotClass: "bg-success",
    iconClass: "text-success",
    borderClass: "border-border",
    cardActiveClass: "border-success ring-1 ring-success/25 bg-success/5",
    description: "All enabled services responded within expected status and latency thresholds.",
  },
  degraded: {
    label: "Degraded",
    badgeClass: "border-warning/30 bg-warning/10 text-warning",
    dotClass: "bg-warning",
    iconClass: "text-warning",
    borderClass: "border-warning/30",
    cardActiveClass: "border-warning ring-1 ring-warning/25 bg-warning/5",
    description:
      "One or more services exceeded their degraded latency threshold or have not yet been checked.",
  },
  unhealthy: {
    label: "Unhealthy",
    badgeClass: "border-danger/25 bg-danger/10 text-danger",
    dotClass: "bg-danger",
    iconClass: "text-danger",
    borderClass: "border-danger/30",
    cardActiveClass: "border-danger ring-1 ring-danger/20 bg-danger/5",
    description: "One or more enabled services failed their most recent health check.",
  },
  unknown: {
    label: "Unknown",
    badgeClass: "border-border bg-background text-secondary-foreground",
    dotClass: "bg-muted-foreground",
    iconClass: "text-muted-foreground",
    borderClass: "border-border",
    cardActiveClass: "border-foreground/30 ring-1 ring-foreground/10 bg-background",
    description: "No enabled services have reported a completed health check yet.",
  },
};

export const FAILURE_REASON_LABELS: Record<HealthFailureReason, string> = {
  timeout: "Request timeout",
  connection_failed: "Connection failed",
  dns_failed: "DNS resolution failed",
  unexpected_status: "Unexpected HTTP status",
  ssrf_blocked: "Blocked by SSRF policy",
  invalid_url: "Invalid configured URL",
  too_many_redirects: "Too many redirects",
  invalid_redirect: "Invalid redirect location",
  disabled: "Service disabled",
};

export function formatFailureReason(reason: HealthFailureReason | null | undefined): string {
  if (!reason) return "—";
  return FAILURE_REASON_LABELS[reason] ?? reason;
}

export function formatLatencyMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "—";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${Math.round(ms)} ms`;
}

export function formatExpectedStatuses(statuses: number[]): string {
  if (!statuses || statuses.length === 0) return "—";
  return statuses.join(", ");
}

export function formatTimeoutMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "—";
  return ms >= 1000 ? `${(ms / 1000).toFixed(ms % 1000 === 0 ? 0 : 1)} s` : `${ms} ms`;
}
