import type { LogSeverity, LogSourceType, LogTimeRange } from "../types/logs.types";

export {
  formatBytes,
  formatDateTime,
  formatTime,
} from "@/features/overview/utils/format";

export const SEVERITY_META: Record<
  LogSeverity,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
    cardActiveClass: string;
    countClass: string;
  }
> = {
  FATAL: {
    label: "Fatal",
    badgeClass: "border-danger/40 bg-danger/15 text-danger",
    dotClass: "bg-danger",
    cardActiveClass: "border-danger ring-1 ring-danger/25 bg-danger/5",
    countClass: "text-danger",
  },
  ERROR: {
    label: "Error",
    badgeClass: "border-danger/25 bg-danger/10 text-danger",
    dotClass: "bg-danger",
    cardActiveClass: "border-danger ring-1 ring-danger/20 bg-danger/5",
    countClass: "text-danger",
  },
  WARN: {
    label: "Warn",
    badgeClass: "border-warning/30 bg-warning/10 text-warning",
    dotClass: "bg-warning",
    cardActiveClass: "border-warning ring-1 ring-warning/25 bg-warning/5",
    countClass: "text-warning",
  },
  INFO: {
    label: "Info",
    badgeClass: "border-primary/25 bg-primary-subtle text-primary",
    dotClass: "bg-primary",
    cardActiveClass: "border-primary ring-1 ring-primary/25 bg-primary-subtle",
    countClass: "text-primary",
  },
  DEBUG: {
    label: "Debug",
    badgeClass: "border-border bg-background text-secondary-foreground",
    dotClass: "bg-muted-foreground",
    cardActiveClass: "border-foreground/30 ring-1 ring-foreground/10 bg-background",
    countClass: "text-secondary-foreground",
  },
};

export function formatSourceType(type: LogSourceType): string {
  switch (type) {
    case "docker":
      return "Docker";
    case "file":
      return "Host file";
    case "custom":
      return "Custom";
  }
}

export function isValidSourceAlias(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 128) return false;
  return (
    !trimmed.includes("..") &&
    !trimmed.includes("/") &&
    !trimmed.includes("\\") &&
    !trimmed.includes("\0")
  );
}

export function resolveTimeRangeIso(
  range: LogTimeRange,
  nowMs = Date.now(),
): { since?: string; until?: string; error?: string } {
  if (range.preset === "all") return {};

  if (range.preset === "15m") {
    return { since: new Date(nowMs - 15 * 60_000).toISOString() };
  }
  if (range.preset === "1h") {
    return { since: new Date(nowMs - 60 * 60_000).toISOString() };
  }
  if (range.preset === "24h") {
    return { since: new Date(nowMs - 24 * 60 * 60_000).toISOString() };
  }

  let sinceIso: string | undefined;
  let untilIso: string | undefined;

  if (range.customSince.trim().length > 0) {
    const parsed = Date.parse(range.customSince);
    if (Number.isNaN(parsed)) return { error: "Start time is not a valid date." };
    sinceIso = new Date(parsed).toISOString();
  }
  if (range.customUntil.trim().length > 0) {
    const parsed = Date.parse(range.customUntil);
    if (Number.isNaN(parsed)) return { error: "End time is not a valid date." };
    untilIso = new Date(parsed).toISOString();
  }
  if (sinceIso && untilIso && Date.parse(sinceIso) > Date.parse(untilIso)) {
    return { error: "Start time must be earlier than or equal to end time." };
  }

  return { since: sinceIso, until: untilIso };
}

export function truncateFingerprint(fp: string, maxLen = 28): string {
  if (fp.length <= maxLen) return fp;
  return `${fp.slice(0, maxLen - 1)}…`;
}

export function entryKey(entry: {
  source: string;
  timestamp: string | null;
  severity: string;
  fingerprint: string;
  message: string;
}, index: number): string {
  return `${entry.source}|${entry.timestamp ?? "na"}|${entry.severity}|${entry.fingerprint}|${index}`;
}
