import {
  DEFAULT_RESOURCE_THRESHOLDS,
  type ResourceThresholdConfig,
} from "../types/system.types";

export {
  formatBytes,
  formatDateTime,
  formatPercent,
  formatTime,
} from "@/features/overview/utils/format";

export type ResourceTone = "normal" | "warning" | "critical" | "unavailable";

export function classifyResourceUsage(
  percent: number | null | undefined,
  thresholds: ResourceThresholdConfig = DEFAULT_RESOURCE_THRESHOLDS,
): {
  tone: ResourceTone;
  label: string;
  barClass: string;
  badgeClass: string;
} {
  if (percent === null || percent === undefined || !Number.isFinite(percent)) {
    return {
      tone: "unavailable",
      label: "Unavailable",
      barClass: "bg-muted-foreground/40",
      badgeClass: "border-border bg-background text-secondary-foreground",
    };
  }

  if (percent >= thresholds.critical) {
    return {
      tone: "critical",
      label: "Critical",
      barClass: "bg-danger",
      badgeClass: "border-danger/25 bg-danger/10 text-danger",
    };
  }

  if (percent >= thresholds.warning) {
    return {
      tone: "warning",
      label: "Warning",
      barClass: "bg-warning",
      badgeClass: "border-warning/25 bg-warning/10 text-warning",
    };
  }

  return {
    tone: "normal",
    label: "Normal",
    barClass: "bg-success",
    badgeClass: "border-success/20 bg-success/10 text-success",
  };
}

export function formatLongUptime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }

  const total = Math.floor(seconds);
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} ${days === 1 ? "day" : "days"}`);
  if (hours > 0 || days > 0) parts.push(`${hours} ${hours === 1 ? "hour" : "hours"}`);
  parts.push(`${minutes} ${minutes === 1 ? "minute" : "minutes"}`);
  return parts.join(", ");
}

export function formatGhz(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return `${value.toFixed(2)} GHz`;
}

export function textOrDash(value: string | null | undefined): string {
  if (!value || value.trim().length === 0) return "—";
  return value.trim();
}
